// SPDX-License-Identifier: Apache-2.0
import {buildVehicleVisual, vehicleDraws} from '../vendor/vanillajs/modules/scenic3d/index.js';
import {multiplyMatrices, quatMultiply, rotate} from '../vendor/vanillajs/modules/math/index.js';
import {carRecipe, rideHeight} from './sim.js';
import {FIELD} from './field.js';
import {box, lettering, quad, triangle} from './geometry.js';

const WHITE=[.98,.97,.87], INK=[.027,.036,.053], STEEL=[.39,.47,.50];
const SILVER=[.79,.83,.81], RED=[.95,.028,.017], AMBER=[1,.44,.046];
const CARBON=[.009,.014,.026], NAVY=[.019,.053,.129];
const at=(x,y,z)=>[x,y,-z];
const mix=(a,b,t)=>a+(b-a)*t;

// Station, body half-width, shoulder height and crown of the bonnet/deck.
// The nose, pressed front wings and short boot are all part of one continuous shell.
const sections=[
  [-2.16,.815,.57,.035],[-2.05,.885,.638,.046],[-1.76,.944,.742,.06],
  [-1.30,.97,.776,.068],[-.82,.941,.786,.07],[-.42,.933,.80,.042],
  [.47,.935,.808,.038],[1.26,.97,.811,.043],[1.68,.95,.798,.052],
  [2.02,.924,.761,.053],[2.16,.861,.712,.046]
];
function section(z) {
  const i=sections.findIndex(k=>k[0]>=z);
  if(i<=0) {const end=i<0?sections.at(-1):sections[0];return {w:end[1],h:end[2],c:end[3]};}
  const a=sections[i-1],b=sections[i],t=(z-a[0])/(b[0]-a[0]);
  return {w:mix(a[1],b[1],t),h:mix(a[2],b[2],t),c:mix(a[3],b[3],t)};
}
function deck(x,z) {
  const {w,h,c}=section(z),u=Math.abs(x/w);
  // A small centre rise and crease over each front wheel catch the moving sun.
  return [x,h+c*(1-u*u)+.024*(1-Math.min(1,Math.abs(z+1.35)/.74))*Math.max(0,1-Math.abs(u-.76)/.20),z];
}
function roof(x,z) {
  return [x,1.34-.055*(x/.63)**2-.016*((z-.13)/.53)**2,z];
}
function archFloor(z) {
  const dz=Math.abs(Math.abs(z)-carRecipe.wheel.wheelbase/2);
  return dz<.38 ? .34+Math.sqrt(.38**2-dz**2) : .223;
}
const panes = {
  front:[[-.732,.857,-.88],[.732,.857,-.88],roof(.592,-.40),roof(-.592,-.40)],
  rear:[[.755,.856,1.39],[-.755,.856,1.39],roof(-.606,.66),roof(.606,.66)]
};
function pane(corners,u,v) {
  const [a,b,c,d]=corners;
  return a.map((x,i)=>mix(mix(x,b[i],u),mix(d[i],c[i],u),v));
}
function patch(out,point,u0,v0,u1,v1,color,normal) {
  quad(out,point(u0,v0),point(u1,v0),point(u1,v1),point(u0,v1),color,normal);
}
// Slanted block digits, cut from connected horizontal and upright strokes.
// The long diagonal on the 7 keeps the player's number legible at chase distance.
const masks=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','a','abcdefg','abcdfg'];
const strokes={a:[.08,.80,.92,1],b:[.67,.42,.92,.92],c:[.67,.08,.92,.56],
  d:[.08,0,.92,.20],e:[.08,.08,.33,.56],f:[.08,.42,.33,.92],g:[.08,.40,.92,.60]};
function number(out,n,point,color,normal) {
  [...String(n)].forEach((digit,i)=>{
    const p=(u,v)=>point((i+u+.21*(v-.5))/2,v);
    for(const stroke of masks[Number(digit)]) {
      patch(out,p,...strokes[stroke],color,normal);
    }
    if(digit==='7')quad(out,p(.19,0),p(.49,0),p(.92,.80),p(.64,.80),color,normal);
  });
}

// Shape the moving sky reflection across each pane with interpolated normals.
// Opposite edges meet the existing pillars exactly. No extra glass draw calls.
function glazing(out,surface,normal,left,bottom,right,top) {
  for(const [u,v] of [[left,bottom],[right,bottom],[right,top],[left,bottom],[right,top],[left,top]]){
    const p=surface(u,v),n=[...normal];
    n[normal[0]===0?0:2]+=(u-.5)*.32*(normal[2]>0?-1:1);
    n[1]+=(v-.5)*.48;
    const tint=v===top?[.16,.32,.43]:[.015,.042,.071];
    out.push(...p,...n,...tint,p[0],p[2]);
  }
}

function frontFascia(detail,projectors) {
  const normal=[0,0,-1],face=(side,depth)=>(x,y)=>[side*x,y,-2.16-depth];
  const front=face(1,.009);
  // Deep central intake and raked brake ducts, with a thin polished splitter.
  quad(detail,front(-.52,.248),front(.52,.248),front(.46,.433),front(-.46,.433),CARBON,normal);
  for(const y of [.285,.332,.379])patch(detail,face(1,.014),-.463,y,.463,y+.012,[.19,.24,.27],normal);
  box(detail,at,[0,.208,2.11],[1.74,.057,.18],INK);
  patch(detail,face(1,.044),-.84,.212,.84,.228,STEEL,normal);
  patch(detail,front,-.25,.49,.25,.596,CARBON,normal);
  for(const side of [-1,1]){
    const f=face(side,.032),reflector=face(side,.019),lens=face(side,.024);
    quad(detail,f(.56,.26),f(.785,.26),f(.813,.401),f(.534,.42),INK,normal);
    patch(detail,face(side,.038),.581,.336,.775,.354,STEEL,normal);
    const surround=face(side,.013);
    quad(detail,surround(.222,.455),surround(.805,.461),surround(.812,.558),surround(.232,.605),CARBON,normal);
    for(let i=0;i<3;i++) {
      const x=.256+i*.187,w=i===2?.145:.172,h=.577-i*.012;
      patch(detail,reflector,x,.478,x+w,h,i===2?[.59,.17,.02]:STEEL,normal);
      patch(projectors,lens,x+.009,.495,x+w-.009,h-.012,i===2?AMBER:[.86,.96,1],normal);
      patch(projectors,lens,x,.476,x+w,.488,i===2?AMBER:[.41,.80,1],normal);
    }
    for(let i=0;i<3;i++)patch(detail,face(side,.014),.057+i*.053,.50,.073+i*.053,.58,STEEL,normal);
    // The turn signal returns around the front corner, over the shoulder.
    const corner=(z,y)=>[side*(section(z).w+.012),y,z];
    const marker=(z,y)=>[side*(section(z).w+.018),y,z];
    for(const [a,b] of [[-2.135,-2.05],[-2.05,-1.963]]){
      patch(detail,corner,a,.47,b,.535,INK,[side,0,0]);
      patch(detail,marker,Math.max(a,-2.112),.485,Math.min(b,-1.992),.521,AMBER,[side,0,0]);
    }
  }
}

function tailPanel(detail,lamps) {
  const normal=[0,0,1],back=(side,depth)=>(x,y)=>[side*x,y,2.16+depth];
  patch(detail,back(1,.005),-.837,.424,.837,.706,CARBON,normal);
  patch(detail,back(1,.009),-.831,.693,.831,.71,STEEL,[0,.35,1]);
  patch(detail,back(1,.031),-.81,.188,.81,.294,INK,normal);
  // Recessed diffuser with six fins. Each outlet has a lip and dark bore.
  for(const side of [-1,1]){
    for(const x of [.08,.26,.43]){
      const fin=back(side,.042);
      quad(detail,fin(x,.161),fin(x+.03,.165),fin(x+.025,.286),fin(x,.286),STEEL,[side*.5,0,1]);
    }
    const pipe=(i,r,d)=>back(side,d)(.609+r*Math.cos(i*Math.PI/5),.245+r*Math.sin(i*Math.PI/5));
    for(let i=0;i<10;i++){
      const tint=i<5?SILVER:STEEL;
      quad(detail,pipe(i,.088,.051),pipe(i+1,.088,.051),pipe(i+1,.068,.046),pipe(i,.068,.046),tint,normal);
      triangle(detail,pipe(0,0,.039),pipe(i,.068,.046),pipe(i+1,.068,.046),CARBON,normal);
    }
    // Three swept, two-tone lenses with bright light guides and dark gutters.
    for(const [x,w,color] of [[.295,.183,RED],[.497,.165,RED],[.682,.12,AMBER]]){
      const lens=(u,v)=>back(side,.016)(x+u*w+.021*v,.465+.016*u+v*(.215-.038*x));
      patch(lamps,lens,0,0,1,1,color===RED?[.47,.008,.016]:[.59,.151,.012],normal);
      const top=(u,v)=>{const p=lens(u,v);p[2]+=.004;return p;};
      patch(lamps,top,.04,.37,.96,.94,color,normal);
      patch(lamps,top,.04,.14,.96,.25,color===RED?[1,.17,.07]:[1,.67,.18],normal);
    }
  }
}

function coachwork(night){
  const shell=[], detail=[], glass=[], lamps=[], projectors=[];
  const stations=new Set(sections.map(row=>row[0]));
  for(const axle of [-1.31,1.31]){
    stations.add(axle-.395); stations.add(axle+.395);
    for(let i=0;i<=12;i++) stations.add(axle-.38*Math.cos(Math.PI*i/12));
  }
  const zs=[...stations].sort((a,b)=>a-b);
  for(let i=1;i<zs.length;i++){
    const a=zs[i-1],b=zs[i],sa=section(a),sb=section(b);
    for(const s of [-1,1]){
      for(const [inner,outer] of [[0,.54],[.54,.76],[.76,.92],[.92,1]]) {
        quad(shell,deck(s*inner*sa.w,a),deck(s*inner*sb.w,b),deck(s*outer*sb.w,b),deck(s*outer*sa.w,a),
          WHITE,[s*inner*.14,.98,0]);
      }
      const side=(z,f,atTop)=>[s*(f.w-(atTop?0:.037)),atTop?f.h:archFloor(z),z];
      const crease=(z,f)=>[s*(f.w+.006),Math.max(f.h-.135,archFloor(z)+.015),z];
      quad(shell,side(a,sa,false),side(b,sb,false),crease(b,sb),crease(a,sa),[.87,.89,.91],[s,-.12,0]);
      quad(shell,crease(a,sa),crease(b,sb),side(b,sb,true),side(a,sa,true),WHITE,[s,.23,0]);
      // Return lip behind each wheel opening gives the flared fender thickness.
      if(archFloor((a+b)/2)>.25) {
        const p=side(a,sa,false),q=side(b,sb,false);
        quad(detail,p,q,[q[0]-s*.084,q[1]+.012,b],[p[0]-s*.084,p[1]+.012,a],INK,[s,-.35,0]);
      }
    }
  }
  for(const [z,normal] of [[-2.16,[0,0,-1]],[2.16,[0,0,1]]]){
    const f=section(z);
    for(const [left,right] of [[-1,-.60],[-.60,0],[0,.6],[.6,1]]){
      quad(shell,[left*(f.w-.032),.223,z],[right*(f.w-.032),.223,z],deck(right*f.w,z),deck(left*f.w,z),WHITE,normal);
    }
  }
  for(const z of [-.40,.13]) for(const [left,right] of [[-.606,-.32],[-.32,0],[0,.32],[.32,.606]]){
    const end=z+.53;quad(shell,roof(left,z),roof(left,end),roof(right,end),roof(right,z),WHITE,[left*.20,1,0]);
  }
  for(const side of [-1,1]){
    const windows=[[side*.732,.857,-.88],[side*.755,.856,1.39],roof(side*.606,.66),roof(side*.592,-.40)];
    const surface=(u,v)=>pane(windows,u,v);
    // Leave the opaque pillars clear of the transparent triangles.
    for(const [l,r] of [[.045,.46],[.50,.77],[.785,.89]])
      glazing(glass,surface,[side,.30,0],l,.055,r,1);
    for(const [a,b,color] of [[0,.045,WHITE],[.46,.50,INK],[.77,.785,INK],[.89,1,WHITE]]){
      patch(color===WHITE?shell:detail,surface,a,0,b,1,color,[side,.28,0]);
    }
    patch(detail,surface,.04,0,.93,.055,INK,[side,.3,0]);
    for(const z of [-.50,.49]) box(detail,at,[side*.937,.717,-z],[.016,.028,.126],INK);
    // Mirror stalk and swept two-tone housing.
    box(detail,at,[side*.83,.904,.66],[.19,.038,.061],INK);
    box(shell,at,[side*.933,.93,.65],[.158,.089,.147],WHITE);
    box(detail,at,[side*.933,.933,.573],[.126,.054,.012],SILVER);
    box(detail,at,[side*.932,.244,0],[.053,.071,1.77],INK);
  }
  // Dark cockpit floor and a pair of bucket-seat backs sit behind the glass.
  quad(detail,[-.73,.862,-.862],[.73,.862,-.862],[.75,.862,1.37],[-.75,.862,1.37],INK,[0,1,0]);
  for(const side of [-1,1]) {
    const seat=(x,y)=>[side*.366+x,y,.185+.32*(y-.86)];
    quad(detail,seat(-.212,.862),seat(.212,.862),seat(.156,1.108),seat(-.156,1.108),CARBON,[0,.33,-1]);
    box(detail,at,[side*.366,1.126,-.276],[.215,.16,.122],INK);
    const skirt=(z,y)=>[side*.962,y,z];
    patch(detail,skirt,-.84,.232,.84,.257,STEEL,[side,0,0]);
  }
  for(const [name,corners] of Object.entries(panes)){
    const v=(u,t)=>pane(corners,u,t),normal=[0,.62,name==='front'?-.78:.78];
    glazing(glass,v,normal,.024,.038,.976,.967);
    patch(detail,v,0,0,1,.038,INK,normal);
    patch(detail,v,0,.967,1,1,INK,normal);
    for(const u of [0,.976]) patch(detail,v,u,0,u+.024,1,INK,normal);
    if(name==='rear'){
      // Two pale cage diagonals are tucked behind the tinted backlight.
      for(const s of [-1,1]){
        const p=(u,t)=>{const q=v(s<0?u:1-u,t); q[2]-=.055; return q;};
        quad(detail,p(.12,.08),p(.148,.08),p(.823,.87),p(.795,.87),SILVER,normal);
      }
      const heater=(u,t)=>{const p=v(u,t);p[2]-=.009;return p;};
      for(const t of [.28,.46,.64]) patch(detail,heater,.035,t,.965,t+.006,[.26,.27,.23],normal);
    }
  }
  // Pressed bonnet extractors have discrete louvers and a painted centre rib.
  for(const side of [-1,1]) for(let j=0;j<4;j++){
    const z=-1.50+.065*j, f=(x,z)=>{const p=deck(x,z);p[1]+=.006;return p;};
    quad(detail,f(side*.41,z),f(side*.65,z+.032),f(side*.645,z+.061),f(side*.405,z+.029),INK,[0,1,0]);
  }
  // The raised bumper shoulders turn the corner of the nose and boot. A narrow
  // seam and the projecting splitter keep the two fascias separate at distance.
  for (const [z,dir] of [[-2.16,-1],[2.16,1]]) {
    const y=z<0?.405:.418;
    for(const sign of [-1,1]){
      const corner=(x,h,along)=>[sign*x,h,z+dir*along];
      quad(shell,corner(.66,y,.015),corner(.85,y+.01,.018),corner(.858,y-.102,.025),corner(.69,y-.08,.028),WHITE,[0,.16,dir]);
      quad(shell,corner(.85,y+.01,.018),corner(.933,y+.026,-.30),corner(.928,y-.075,-.32),corner(.858,y-.102,.025),WHITE,[sign*.88,.15,dir*.36]);
      quad(detail,corner(.69,y-.09,.028),corner(.858,y-.111,.025),corner(.858,y-.129,.025),corner(.69,y-.108,.028),INK,[0,0,dir]);
    }
  }
  // Opaque visor and a small grid-series wordmark, reflected for -Z viewing.
  const visor=(x,y)=>{const p=pane(panes.front,x,y); p[2]-=.012; return p;};
  patch(detail,visor,.017,.787,.983,.966,NAVY,[0,.64,-.77]);
  lettering(detail,'OVERDRIVE',.017,(x,y)=>{
    const p=visor(.5-x/1.18,.805+y/.58); p[2]-=.005; return p;
  },WHITE);
  frontFascia(detail,night?projectors:detail);
  tailPanel(detail,lamps);
  for(const s of [-1,1]){
    // Tapered two-plane rear wing on raked stanchions.
    const strut=(x,y,z)=>[s*.566+x,y,z];
    for (const x of [-.025,.025]) {
      quad(detail,strut(x,.763,1.64),strut(x,.765,1.80),strut(x,1.085,1.97),strut(x,1.08,1.87),INK,[Math.sign(x),0,0]);
    }
    quad(detail,strut(-.025,.765,1.80),strut(.025,.765,1.80),strut(.025,1.085,1.97),strut(-.025,1.085,1.97),STEEL,[0,.22,1]);
    box(shell,at,[s*.928,1.096,-1.92],[.041,.174,.359],WHITE);
  }
  quad(detail,[-.94,1.055,1.737],[.94,1.055,1.737],[.94,1.11,2.058],[-.94,1.11,2.058],INK,[0,1,-.16]);
  quad(detail,[-.94,1.11,2.058],[.94,1.11,2.058],[.94,1.076,2.07],[-.94,1.076,2.07],STEEL,[0,.1,1]);
  return {shell,detail,glass,lamps,projectors};
}

// Each identity has its own panel layout, high-contrast secondary colour and race number.
// Coordinates are on the body surfaces so the graphics follow the bonnet crown and roof.
const schemes=[
  {bands:[[-.51,-.35],[.35,.51]],accent:[.98,.85,.23],kick:.48},
  {bands:[[-.58,-.31],[-.25,-.20]],accent:[.065,.095,.16],kick:-.37},
  {bands:[[-.41,-.34],[-.26,.06]],accent:WHITE,kick:.18},
  {bands:[[.12,.25],[.32,.49]],accent:[.94,.64,.29],kick:-.57},
  {bands:[[-.44,-.31],[.16,.46]],accent:INK,kick:.62},
  {bands:[[-.48,-.38],[-.34,-.10]],accent:WHITE,kick:-.18}
];
function raceGraphics(driver) {
  const out=[], {bands,accent,kick}=schemes[driver.id];
  const contrast=driver.id===1||driver.id===4 ? WHITE : NAVY;
  const colorFor=i=>driver.id===5 && !i?NAVY:accent;
  // Follow actual changes of slope, leaving enough budget for wrapping the
  // graphic around the bumper, sill and aerofoil.
  const surfaces=[[deck,[-2.16,-2.05,-1.76,-1.30,-.89]],
    [deck,[1.39,1.68,2.02,2.16]],[roof,[-.398,.13,.657]]];
  for(const [index,[left,right]] of bands.entries()) {
    for(const [fn,stations] of surfaces){
      const vertex=(x,z)=>{const p=fn(x,z);p[1]+=.006;return p;};
      for(let i=1;i<stations.length;i++){
        const a=stations[i-1],b=stations[i];
        quad(out,vertex(left,a),vertex(left,b),vertex(right,b),vertex(right,a),colorFor(index),[0,1,0]);
      }
    }
  }
  const roofID=(u,v)=>{const p=roof((u-.5)*.83,.523-v*.76);p[1]+=.019;return p;};
  for(let col=0;col<4;col++) for(let row=0;row<2;row++)
    patch(out,roofID,-.036+col*.268,-.02+row*.52,-.036+(col+1)*.268,-.02+(row+1)*.52,WHITE,[0,1,0]);
  number(out,driver.number,(u,v)=>{const p=roofID(u,v);p[1]+=.014;return p;},NAVY,[0,1,0]);
  for(const side of [-1,1]){
    const normal=[side,0,0];
    const stripe=(z,y)=>[side*(section(z).w+.011),y,z];
    // Twin rising sweeps and a broken shoulder flash above the rear tyre.
    for(const [height,width,tint] of [[.305,.158,contrast],[.486,.066,accent]]) {
      const end=height+.145+kick*.095;
      quad(out,stripe(-.87,height),stripe(-.86,height+width),stripe(.856,end+width),stripe(.72,end),tint,normal);
    }
    for(let i=0;i<4;i++) {
      const z=.80+.217*i;
      quad(out,stripe(z,.729),stripe(z+.125,.79),stripe(z+.285,.791),stripe(z+.156,.729),i===0?contrast:accent,normal);
    }
    const badge=(u,v,depth)=>[side*depth,.358+.34*v,-side*(u-.5+.094*(v-.5))*.74-.018];
    patch(out,(u,v)=>badge(u,v,.955),-.08,-.105,1.08,1.105,NAVY,normal);
    patch(out,(u,v)=>badge(u,v,.959),-.05,-.055,1.05,1.055,WHITE,normal);
    number(out,driver.number,(u,v)=>badge(u,v,.963),NAVY,normal);
    const sill=(z,y)=>[side*.967,y,z];
    patch(out,sill,-.851,.265,.846,.281,accent,normal);
    // Three canted strokes echo the original menu mark on the wing tips.
    for(let i=0;i<3;i++){
      const z=1.79+i*.068;
      const mark=(z,y)=>[side*.952,y,z];
      quad(out,mark(z,1.045),mark(z+.041,1.045),mark(z+.087,1.142),mark(z+.046,1.142),accent,normal);
    }
  }
  const rear=(u,v)=>{const p=pane(panes.rear,u,v);p[2]+=.011;return p;};
  patch(out,rear,.016,.77,.984,.955,NAVY,[0,.62,.78]);
  patch(out,rear,.016,.741,.984,.77,accent,[0,.62,.78]);
  for(const side of [-1,1])for(let i=0;i<3;i++){
    const u=.5+side*(.25+i*.064);
    const flash=(x,y)=>{const p=rear(x,y);p[2]+=.006;return p;};
    quad(out,flash(u,.79),flash(u+.04,.79),flash(u+.07,.936),flash(u+.03,.936),accent,[0,.62,.78]);
  }
  const plate=(u,v)=>[(u-.5)*.454,.461+v*.212,2.181];
  patch(out,plate,-.085,-.04,1.085,1.04,NAVY,[0,0,1]);
  number(out,driver.number,(u,v)=>[(u-.5)*.453,.467+v*.198,2.187],WHITE,[0,0,1]);
  for(const [i,[l,r]] of bands.entries())patch(out,(u,v)=>[u,v,2.164],l,.295,r,.42,colorFor(i),[0,0,1]);
  patch(out,(u,v)=>[u,v,2.073],-.90,1.079,.90,1.104,accent,[0,0,1]);
  return new Float32Array(out);
}

// Shared, hub-local mesh. Each side has a machined lip, swept two-tone
// spokes, dark rotor and a single gold index mark that follows wheel spin.
function racingWheel({radius,width}) {
  const tyre=[],rim=[],step=Math.PI/10;
  const radial=(x,r,t)=>[x*width,Math.cos(t)*r*radius,Math.sin(t)*r*radius];
  const profile=[[-.5,.58],[-.5,.88],[-.32,1],[.32,1],[.5,.88],[.5,.58]];
  for(let i=0;i<20;i++){
    const a=i*step,b=(i+1)*step,m=(a+b)/2;
    for(let k=1;k<profile.length;k++){
      const [x,r]=profile[k-1],[y,s]=profile[k];
      const nx=(r-s)*radius,ny=(y-x)*width,length=Math.hypot(nx,ny);
      const normal=[nx/length,Math.cos(m)*ny/length,Math.sin(m)*ny/length];
      quad(tyre,radial(x,r,a),radial(x,r,b),radial(y,s,b),radial(y,s,a),k===3?CARBON:INK,normal);
    }
    for(const side of [-1,1]){
      const face=[side,0,0],p=(x,r,t)=>radial(side*x,r,t);
      triangle(rim,p(.462,0,0),p(.462,.635,a),p(.462,.635,b),[.12,.145,.164],face);
      quad(rim,p(.52,.715,a),p(.52,.715,b),p(.54,.61,b),p(.54,.61,a),i===0?AMBER:SILVER,
        [side*.88,Math.cos(m)*.47,Math.sin(m)*.47]);
      if(i%2)continue;
      for(const [u,v,color] of [[-.21,.055,WHITE],[.055,.21,STEEL]]){
        quad(rim,p(.58,.14,a+u),p(.58,.14,a+v),p(.535,.642,a+.105+.40*v),p(.535,.642,a+.105+.40*u),color,face);
      }
      triangle(rim,p(.60,0,0),p(.586,.19,a),p(.586,.19,a+2*step),i%4?STEEL:SILVER,face);
    }
  }
  return {tyre,rim};
}

export function touringMeshes(renderer,night=false) {
  const rig=buildVehicleVisual('touring',{profile:'low'});
  const {shell,detail,glass,lamps,projectors}=coachwork(night);
  const mesh=v=>renderer.mesh(new Float32Array(v));
  const {tyre,rim}=racingWheel(rig.wheels[0]);
  return {rig,shell:mesh(shell),detail:mesh(detail),glass:mesh(glass),lamps:mesh(lamps),
    projectors:night ? mesh(projectors) : null,
    tyre:mesh(tyre),rim:mesh(rim),tyreMaterial:{roughness:.93},rimMaterial:{roughness:.23,metalness:.62,emission:night ? .12 : 0},
    liveries:FIELD.map(d=>({paint:{color:[1,3,5].map(i=>parseInt(d.color.slice(i,i+2),16)/255),roughness:.20,metalness:.38,emission:night ? .19 : 0},
      graphics:mesh(raceGraphics(d))}))};
}

export function bodyTransform(p) {
  const qYaw=[0,Math.sin(p.yaw/2),0,Math.cos(p.yaw/2)];
  const qPitch=[Math.sin(p.pitch/2),0,0,Math.cos(p.pitch/2)];
  const qRoll=[0,0,Math.sin(p.roll/2),Math.cos(p.roll/2)];
  const q=quatMultiply(quatMultiply(qYaw,qPitch),qRoll);
  const right=rotate(q,[1,0,0]), up=rotate(q,[0,1,0]), back=rotate(q,[0,0,1]);
  return [...right,0,...up,0,...back,0,p.x-up[0]*rideHeight,p.y-up[1]*rideHeight,p.z-up[2]*rideHeight,1];
}

export function wheelTransforms(rig,p,root) {
  const draws=vehicleDraws(rig,{steer:-p.steering,wheelSpin:p.wheelSpin});
  const wheels=[];
  for(const {part,matrix} of draws) {
    if(part.wheel===null || wheels[part.wheel]) continue;
    const w=rig.wheels[part.wheel];
    // The physics solver mounts each suspension strut on the chassis, then
    // measures its extension vertically in world space, even on a bank.
    matrix[12]=Math.sign(w.position[0])*carRecipe.wheel.track/2;
    matrix[13]=rideHeight;
    matrix[14]=(w.front?-1:1)*carRecipe.wheel.wheelbase/2;
    const scale=carRecipe.wheel.radius/w.radius;
    for(const k of [0,1,2,4,5,6,8,9,10]) matrix[k]*=scale;
    const world=multiplyMatrices(root,matrix);
    world[13]-=carRecipe.suspension.restLength-p.compression[part.wheel];
    wheels[part.wheel]=world;
  }
  return wheels;
}
