// SPDX-License-Identifier: Apache-2.0
import {FixedClock} from '../vendor/vanillajs/modules/time/index.js';
import {TouringAudio, DEFAULT_VOLUMES} from './audio.js';
import {attachDriverInput} from './driver-input.js';
import {championshipUI} from './championship-ui.js';
import {createGarageExperience} from './garage-experience.js';
import {garageModel} from './garage-catalog.js';
import {openUnderground} from './underground-entry.js';
import {createRecording} from './replay.js';
import {controllerMenu, menuAction} from './controller-menu.js';
import {track} from './track.js';
import {ridge} from './ridge.js';
import {orbital} from './orbital.js';
import {createRocketRace,startRocketRace,stepRocketRace,recoverRocketCar} from './rocket-race.js';
import {quatInterpolate} from '../vendor/vanillajs/modules/math/index.js';
import {skyway} from './skyway.js';
import {createNitroRace,startNitroRace,stepNitroRace,recoverNitroCar} from './nitro-race.js';
import {FIELD, PLAYER_ID} from './field.js';
import {createScene} from './scene.js';
import {courseEnvironment, eventTitle, validateEnvironment} from './environment.js';
import {createMap, drawCoursePreview} from './map.js';
import {createRace, startRace, pauseRace, resumeRace, stepRace, recoverCar, progress, STEP} from './sim.js';

const $ = id => document.getElementById(id);
const canvas = $('world');
const clock = new FixedClock({step:STEP});
const audio = new TouringAudio();
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');
let pixelRatio = 1;
const mixer = Object.keys(DEFAULT_VOLUMES);
let reducedEffects;
let quality = 'auto';
function standaloneRace(course) {
  if (course===orbital) return createRocketRace();
  return course===skyway ? createNitroRace(undefined,course) : createRace(undefined,course);
}
// A paid grid belongs to one event for the lifetime of this page. Returning
// to the board ends the attempt instead of reusing it in the practice menu.
const underground = openUnderground('race');
const rival = FIELD[underground?.event.rivalId];
function streetRace() {
  const {event,car} = underground;
  return createRace(event.seed,event.course === 'ridge' ? ridge : track,car);
}
let race = underground ? streetRace() : createRace();
let standaloneCourse = race.course;
let standaloneEnvironment = 'day';
let environment = underground?.event.environment ?? 'day';
let settlement = '', settling = false;
let recording;
let drawMap = createMap($('map'), race.course);
let scene, error = '', grid = !!underground, camera = 'chase', sound = true;
let lastTime = null, lastPanel = '', soundGeneration = 0;
const phase = () => garage.visible ? 'garage' : error ? 'error' : championship.visible ? 'championship' : grid ? 'grid' : race.phase;
const driving = () => ['countdown','racing'].includes(phase());
const modalOpen = () => !!document.querySelector('dialog[open]');
const focused = () => (input.source !== 'keyboard' || document.activeElement === canvas) && document.hasFocus() && !document.hidden && !modalOpen();
const input = attachDriverInput(window, () => driving() && focused(), handleAction, lostController, $('touch-controls'), () => race.course.discipline);
const controller = controllerMenu(input, showSource);
const revision = document.querySelector('meta[name=game-revision]').content || null;
const championship = championshipUI({revision, formatTime, grid:() => enterGrid(true),
  downloadReplay, anthem:playAudio,
  changed(screen) {
    resetClock();
    stopAudio();
    updatePanel(true);
    if (screen === 'trophy') {
      audio.selectMusic('championship');
      playAudio();
    }
  },
  leave() {
    installRace(standaloneRace(standaloneCourse),standaloneEnvironment);
    updatePanel();
    $('enter-woc').focus();
  }
});
const garage = createGarageExperience({host:$('garage'), viewport:$('garage-view'),
  canvas:$('garage-canvas'), status:$('garage-graphics-status'), boundary:resetClock,
  changed:() => updatePanel(true), leave:() => $(error ? 'error-garage' : 'enter-garage').focus()});
let inputNotice = '';
function showSource(kind) {
  inputNotice = '';
  document.body.dataset.input = kind;
  $('foot-keys').hidden = kind !== 'keyboard';
  lastPanel = '';
  updatePanel();
  if (phase() === 'menu') $('start').focus();
  if (championship.visible) championship.focus();
  if (phase() === 'paused') $('continue').focus();
}
function lostController() {
  inputNotice = 'Controller unavailable. Reconnect and select it in Controller, or choose another input.';
  pause();
  lastPanel = '';
  updatePanel();
}
document.body.dataset.input = 'keyboard';
$('controllers').onclick = () => { pause(); input.clear(); controller.open(); };
let announcedPlace, candidatePlace, candidateSince, placeMessage, placeUntil;
let stuntPoints=0, lastAward=0, awardUntil=0;
const set = (id, value) => {
  const element = $(id), text = String(value);
  if (element.textContent !== text) element.textContent = text;
};
function formatTime(ticks) {
  const ms = Math.round(1000 * ticks * STEP);
  return Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2,'0')
    + '.' + String(ms % 1000).padStart(3,'0');
}
function stopAudio() {
  soundGeneration++;
  audio.stop();
}
async function playAudio() {
  if (!sound || !(driving() || (championship.celebrating && document.hasFocus() && !document.hidden && !modalOpen()))) return;
  const generation = ++soundGeneration;
  if (!await audio.start() && generation === soundGeneration) {
    sound = false;
    syncSound();
  }
}
function syncSound() {
  set('sound-state', sound ? 'on' : 'off');
  $('sound').setAttribute('aria-pressed', String(sound));
}
function resetClock() {
  lastTime = null;
  clock.reset();
  input.clear();
}
function resetPresentation() {
  scene?.resetEffects();
  announcedPlace = candidatePlace = race.player.position;
  candidateSince = placeUntil = 0;
  placeMessage = '';
  stuntPoints=lastAward=awardUntil=0;
}
function installRace(next, nextEnvironment = environment) {
  const courseChanged = race.course !== next.course;
  const sceneChanged = courseChanged || environment !== nextEnvironment;
  environment = validateEnvironment(nextEnvironment);
  race = next;
  recording = null;
  resetPresentation();
  if (courseChanged) {
    camera = 'chase';
    drawMap = createMap($('map'),race.course);
  }
  if (sceneChanged) {
    scene?.dispose();
    initializeScene();
  }
  displayCourse(race.course);
}
function enterGrid(round = false) {
  if (underground && phase() !== 'paused') return;
  if (error || (input.source === 'gamepad' && input.pads.index === null)) { if (!error) controller.open(); return; }
  if (!round && !['menu','paused','finished'].includes(phase())) return;
  stopAudio();
  resetClock();
  if (championship.active) championship.abandon(race);
  if (underground) {
    underground.abandon();
    installRace(streetRace());
  } else {
    installRace(round ? championship.takeGrid() : standaloneRace(race.course), round ? 'day' : environment);
  }
  grid = true;
  canvas.focus({preventScroll:true});
  updatePanel();
}
function pause() {
  if (championship.celebrating) { stopAudio(); return; }
  if (grid) {
    // Focus changes, settings and device selection must leave this grid armed
    // only for a fresh input. An explicit button handles cancellation.
    if (underground) { resetClock(); return; }
    grid = false;
    if (championship.active) {
      championship.abandon(race);
      championship.briefing();
    }
  }
  else if (driving()) pauseRace(race);
  else return;
  resetClock();
  stopAudio();
  updatePanel();
}
function resume() {
  if (phase() !== 'paused' || document.hidden || modalOpen() || !input.canStart()) return;
  canvas.focus({preventScroll:true});
  if (!focused()) return;
  resetClock();
  resumeRace(race);
  playAudio();
  updatePanel();
}
function updatePanel(screenChanged = false) {
  const mode = phase();
  if (mode === lastPanel && !screenChanged) return;
  lastPanel = mode;
  document.body.dataset.phase = mode;
  $('menu').hidden = mode !== 'menu';
  $('hud').hidden = ['menu','championship','garage','grid','error'].includes(mode);
  canvas.hidden = mode === 'garage';
  $('woc').hidden = mode !== 'championship';
  $('overlay').hidden = !['grid','paused','finished','error'].includes(mode);
  $('touch-arm').hidden = !(mode === 'grid' && input.hasTouch && (navigator.maxTouchPoints > 0 || input.source === 'touch'));
  $('continue').hidden = mode !== 'paused';
  $('restart').hidden = !['paused','finished'].includes(mode);
  $('restart').className = mode === 'finished' ? 'primary' : '';
  $('courses').hidden = !['paused','finished'].includes(mode);
  $('results').hidden = mode !== 'finished';
  $('error-garage').hidden = mode !== 'error';
  $('save-drive').hidden = mode !== 'finished' || !recording?.complete;
  $('signal').hidden = true;
  $('lights').hidden = true;
  const titles = {grid:'On the grid', paused:'Race paused', finished:race.player.position === 1 ? 'Race winner' : 'Chequered flag', error:'Graphics unavailable'};
  const copy = {grid:input.source === 'touch' ? 'Tap Drive with touch to start the countdown.' : input.source === 'keyboard' ? 'Press W or ↑ to take the wheel and start the countdown.' : 'Release all controls, then press Confirm to start the countdown.', paused:inputNotice || 'Resume when you’re ready to drive.',
    finished:'P' + race.player.position + ' of 6  ·  ' + formatTime(race.player.elapsedTicks), error};
  set('panel-title', titles[mode] || '');
  set('panel-course',championship.active ? championship.roundName : eventTitle(race.course,environment));
  set('courses',championship.active ? 'Leave event' : 'Course select');
  if (underground) {
    const car = garageModel(underground.car.modelId).displayName;
    const target = rival ? 'Finish ahead of #' + rival.number + ' ' + rival.name + '. ' : '';
    set('panel-course',underground.event.name + ' · ' + eventTitle(race.course,environment));
    set('courses',mode === 'paused' ? 'Abandon run' : 'Back to Underground');
    $('courses').hidden = !['grid','paused','finished','error'].includes(mode);
    $('courses').disabled = settling;
    $('restart').hidden = mode !== 'paused';
    $('watch-replay').hidden = true;
    $('error-garage').hidden = true;
    copy.grid = (underground.car.ownedVehicleId ? '' : 'Loaner · ') + car + ' · ' + target + copy.grid;
    copy.paused += ' Restarting or leaving this run pays nothing.';
    copy.finished += ' · ' + settlement;
  }
  if(mode==='grid' && race.course===orbital) {
    copy.grid+=' Grip is automatic on walls and ceilings.';
  }
  set('panel-copy', copy[mode] || '');
  if (mode === 'finished') {
    stopAudio();
    $('classification').replaceChildren(...race.order.map(driver => {
      const item = document.createElement('li'), name = document.createElement('span');
      const time = document.createElement('strong');
      item.dataset.id = driver.id;
      item.classList.toggle('player-row', driver.id === PLAYER_ID);
      name.textContent = driver.position + '.  ' + driver.name + '  #' + driver.number;
      name.style.setProperty('--paint',driver.color);
      const penalty = driver.recoveries ? ' (+' + driver.recoveries*3 + 's)' : '';
      time.textContent = (driver.finishTicks === null ? 'Racing at flag' : formatTime(driver.finishTicks)) + penalty;
      item.append(name,time);
      return item;
    }));
    const splitTimes = race.course.closed ? race.player.lapTicks : race.player.splitTicks;
    $('splits').replaceChildren(...splitTimes.map((ticks, i) => {
      const item = document.createElement('li'), time = document.createElement('strong');
      if (race.course.closed && i === splitTimes.indexOf(Math.min(...splitTimes))) {
        item.className='best-lap';
        item.title='Fastest lap';
      }
      item.append((race.course.closed ? 'Lap ' : 'CP ') + (i+1), time);
      time.textContent = formatTime(ticks);
      return item;
    }));
    $(underground ? 'courses' : 'restart').focus({preventScroll:true});
  }
  if (mode === 'paused' && !document.hidden && !modalOpen()) {
    $('continue').focus({preventScroll:true});
  }
  const statuses = {garage:'After Hours Motor Works · Local vehicle ownership', championship:championship.announcement, menu:'Race selection', grid:'Awaiting driver input', countdown:'Starting grid',
    racing:'Race live', paused:'Paused', finished:race.player.position === 1 ? 'Race winner' : 'Chequered flag', error:'Renderer offline'};
  set('status', championship.active ? championship.roundName+' · '+statuses[mode] : statuses[mode]);
}
function graphicsError(message) {
  pause();
  error = message;
  updatePanel();
}
function initializeScene() {
  try {
    environment = courseEnvironment(race.course, environment);
    scene = createScene(canvas, race.course, pixelRatio, environment, underground?.car);
    error = '';
    updatePanel();
  } catch (failure) {
    console.error(failure);
    graphicsError('WebGL could not start. Enable hardware acceleration or try a WebGL-capable browser, then reload.');
  }
}
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  graphicsError('WebGL context lost. The race is suspended while the browser restores graphics.');
});
canvas.addEventListener('webglcontextrestored', () => {
  scene?.dispose();
  initializeScene();
});
function displayCourse(course) {
  const circuit = course.closed;
  const night = environment === 'night';
  const nitro = course===skyway;
  const rocket=course===orbital;
  $('environments').hidden=nitro || rocket;
  $('rocket-hud').hidden=!rocket;
  set('car-class',rocket ? 'Rocket class' : 'Touring class');
  set('car-name',rocket ? 'Vector 27' : 'Ignition GT');
  $('choose-orbital').setAttribute('aria-pressed',String(rocket));
  $('nitro-hud').hidden=!nitro;
  $('choose-skyway').setAttribute('aria-pressed',String(nitro));
  const title = eventTitle(course,environment);
  document.body.dataset.environment = environment;
  document.body.dataset.course = course.id;
  $('choose-day').setAttribute('aria-pressed', String(!night));
  $('choose-night').setAttribute('aria-pressed', String(night));
  $('night-score').hidden = !night;
  set('course-label', rocket ? 'Rocket Overdrive' : nitro ? 'Nitro Overdrive' : night ? course.name+' · After Dark' : 'Course select');
  $('choose-speedway').setAttribute('aria-pressed', String(circuit));
  $('choose-ridge').setAttribute('aria-pressed', String(course===ridge));
  set('title-first', rocket ? 'Orbital' : nitro ? 'Nitro' : night ? (circuit ? 'Nightshift' : 'Midnight') : (circuit ? 'Overdrive' : 'Redline'));
  set('title-last', rocket ? 'Spine' : nitro ? 'Skyway' : circuit ? 'Speedway' : night ? 'Descent' : 'Ridge');
  set('distance', (course.length/1000).toFixed(2) + ' km');
  set('format', rocket ? 'Gravity sprint' : nitro ? 'Stunt sprint' : circuit ? '3 laps' : 'Mountain sprint');
  set('progress-label', circuit ? 'Lap' : 'Checkpoint');
  set('progress-total', ' / ' + (circuit ? 3 : course.gates.length-2));
  set('map-title', title);
  set('panel-course', title);
  set('split-header', circuit ? 'Your laps' : 'Checkpoint splits');
  $('distance-hud').hidden = circuit;
}
function selectCourse(course) {
  if (phase() !== 'menu' || course === race.course) return;
  resetClock();
  installRace(standaloneRace(course),courseEnvironment(course,environment));
}
function selectEnvironment(next) {
  if (phase() !== 'menu' || next === environment || courseEnvironment(race.course,next)!==next) return;
  environment = validateEnvironment(next);
  resetClock();
  scene?.dispose();
  initializeScene();
  displayCourse(race.course);
}
$('choose-day').onclick = () => selectEnvironment('day');
$('choose-night').onclick = () => selectEnvironment('night');
$('choose-speedway').onclick = () => selectCourse(track);
$('choose-ridge').onclick = () => selectCourse(ridge);
$('choose-orbital').onclick = () => selectCourse(orbital);
$('choose-skyway').onclick = () => selectCourse(skyway);
function downloadReplay(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
$('save-drive').onclick = () => {
  if (phase() === 'finished' && recording?.complete) {
    const suffix = environment === 'night' ? '-night-replay.json' : '-replay.json';
    downloadReplay(recording.export(),'circuit-overdrive-'+race.course.id+suffix);
  }
};
$('courses').onclick = () => {
  if (underground) {
    if (settling || !['grid','paused','finished','error'].includes(phase())) return;
    if (race.phase !== 'finished') underground.abandon();
    window.location.replace('./underground.html');
    return;
  }
  if (!['paused','finished'].includes(phase())) return;
  resetClock();
  stopAudio();
  if (championship.active) {
    championship.abandon(race);
    championship.briefing();
    return;
  }
  installRace(standaloneRace(race.course));
  updatePanel();
  $('choose-'+race.course.id).focus();
};
for (const course of [track,ridge,skyway,orbital]) drawCoursePreview($('preview-'+course.id),course);
displayCourse(race.course);
resetPresentation();
$('enter-woc').onclick = () => {
  if (phase() !== 'menu') return;
  standaloneCourse = race.course;
  standaloneEnvironment = environment;
  selectEnvironment('day');
  championship.open();
};
$('start').onclick = () => enterGrid();
$('error-garage').onclick = $('enter-garage').onclick = () => {
  if (!['menu','error'].includes(phase())) return;
  resetClock();
  stopAudio();
  garage.open();
};
$('restart').onclick = () => { if (['paused','finished'].includes(phase())) enterGrid(championship.active); };
$('continue').onclick = resume;
$('touch-arm').onclick = () => {
  if (!grid || !input.select('touch')) return;
  showSource('touch');
  handleAction('arm');
};
$('sound').onclick = () => {
  sound = !sound;
  syncSound();
  if (sound) playAudio();
  else stopAudio();
};
function applyQuality() {
  const nextRatio = quality === 'mobile' || (quality === 'auto' && coarse.matches) ? .75 : 1;
  const nextReduced = quality === 'reduced' || nextRatio < 1 || (quality === 'auto' && motion.matches);
  if (nextReduced === reducedEffects && nextRatio === pixelRatio) return;
  reducedEffects = nextReduced;
  if (pixelRatio !== nextRatio) {
    pixelRatio = nextRatio;
    if (scene && !error) { scene.dispose(); initializeScene(); }
  }
  document.body.dataset.effects = reducedEffects ? 'reduced' : 'full';
  scene?.resetEffects();
}
function saveSettings() {
  const volumes = Object.fromEntries(mixer.map(name => [name,Number($(name+'-volume').value)/100]));
  try { localStorage.setItem('circuit-overdrive.settings',JSON.stringify({quality,volumes})); } catch {}
}
let saved;
try { saved=JSON.parse(localStorage.getItem('circuit-overdrive.settings')); } catch {}
for (const name of mixer) {
  const slider=$(name+'-volume'), value=saved?.volumes?.[name];
  slider.value=Math.round(100*(Number.isFinite(value) && value>=0 && value<=1 ? value : DEFAULT_VOLUMES[name]));
  const apply=()=>{
    audio.setVolume(name,Number(slider.value)/100);
    set(name+'-level',slider.value+'%');
  };
  apply();
  slider.oninput=()=>{ apply(); saveSettings(); };
}
if (['auto','reduced','full','mobile'].includes(saved?.quality)) quality=saved.quality;
$('effects-quality').value=quality;
$('effects-quality').onchange=()=>{
  quality=$('effects-quality').value;
  applyQuality();
  saveSettings();
};
applyQuality();
$('settings').onclick=()=>{ pause(); $('options').showModal(); };
$('close-settings').onclick=()=>$('options').close();
$('controls').onclick = () => {
  pause();
  $('help').showModal();
};
$('close-help').onclick = () => $('help').close();
window.addEventListener('blur', pause);
canvas.addEventListener('blur', event => {
  if (grid && event.relatedTarget === $('touch-arm')) return;
  if (input.source === 'keyboard') pause();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', () => {
  pause();
  if (underground && race.phase !== 'finished') underground.abandon();
});
// Browser history can restore an old grid without revalidating its Garage.
if (underground) window.addEventListener('pageshow', event => {
  if (event.persisted) location.replace('./underground.html');
});
function handleAction(action) {
  if (document.hidden || !document.hasFocus()) return false;
  if ($('controller-dialog').open) return input.source === 'gamepad' && controller.navigate(action);
  if (garage.visible && (!modalOpen() || $('garage-confirmation').open)) {
    if (action === 'pause' || action === 'back') { garage.back(); return true; }
    return input.source === 'gamepad' && garage.navigate(action);
  }
  if (modalOpen()) return input.source === 'gamepad' && menuAction(action);
  if (underground && grid && !error) {
    const leave = $('courses');
    if (action === 'pause' || action === 'back') {
      (document.activeElement === leave ? canvas : leave).focus();
      return true;
    }
    if (action === 'confirm' && document.activeElement === leave) {
      leave.click();
      return true;
    }
    if (action === 'arm') canvas.focus({preventScroll:true});
  }
  if (championship.visible && (action === 'back' || action === 'pause')) {
    championship.back();
    return true;
  }
  if (input.source === 'gamepad') {
    if (grid && action === 'confirm') action = 'arm';
    else if (grid && action === 'back') action = 'pause';
    else if (phase() === 'paused' && action === 'back') action = 'pause';
    else if (!grid && !driving() && action !== 'pause') return menuAction(action);
  }
  if (action === 'pause' && (driving() || grid || phase() === 'paused')) {
    phase() === 'paused' ? resume() : pause();
    return true;
  }
  if (action === 'arm' && grid && !error && focused() && input.canStart()) {
    grid = false;
    if (race.course===orbital) startRocketRace(race);
    else if (race.course===skyway) startNitroRace(race); else startRace(race);
    const score = championship.active || underground?.event.kind === 'cup' ? 'championship' : race.course===orbital ? 'rocket' : race.course===skyway ? 'nitro' : environment === 'night' ? 'night' : race.course.id;
    audio.selectMusic(score);
    // Standard replay headers cannot express the owned build and career rules.
    if (underground) underground.begin(race);
    else recording = createRecording(race.course.id, race.seed, revision);
    resetClock();
    playAudio();
    updatePanel();
    return true;
  }
  return false;
}
async function finishUnderground() {
  settling = true;
  settlement = 'Saving result…';
  try { settlement = await underground.settle(race); }
  catch { settlement = 'Could not verify this result. Check the Underground board.'; }
  settling = false;
  updatePanel(true);
}
function fixedUpdate() {
  if (!driving()) return;
  if (!focused()) { pause(); return; }
  const {command, camera:switchView, recover} = input.sample();
  if (!driving()) return; // A polled pause or disconnect takes effect on this same tick.
  if (switchView) camera = camera === 'chase' ? 'high' : 'chase';
  const recovered = recover && race.phase === 'racing' && (race.course===orbital ? recoverRocketCar(race) : race.course===skyway ? recoverNitroCar(race) : recoverCar(race));
  recording?.record(command, recovered);
  if (underground) underground.step(race,command);
  else if (championship.active) championship.step(race,command);
  else if (race.course===orbital) stepRocketRace(race,command);
  else if (race.course===skyway) stepNitroRace(race,command);
  else stepRace(race,command);
  if (race.player.nitro?.rewarded) {
    lastAward=race.player.nitro.points-stuntPoints;
    stuntPoints=race.player.nitro.points;
    awardUntil=race.elapsedTicks+90;
  }
  scene.observe(race,reducedEffects);
  if (driving() && sound && audio.update(race.player,command,race.course,race) === false) {
    sound = false;
    syncSound();
  }
  if (championship.active && race.phase === 'finished') {
    stopAudio();
    championship.finish(race,recording);
    return;
  }
  // Only a live transition to the flag can settle. The results panel can be
  // reconstructed after graphics restoration without attempting another write.
  if (underground && race.phase === 'finished') {
    finishUnderground();
    return;
  }
  const place=race.player.position;
  if (candidatePlace !== place) {
    candidatePlace=place;
    candidateSince=race.elapsedTicks;
  } else if (place !== announcedPlace && race.elapsedTicks-candidateSince >= 12) {
    placeMessage=(place<announcedPlace ? 'Up to P' : 'Back to P')+place;
    announcedPlace=place;
    placeUntil=race.elapsedTicks+90;
  }
}
function timingGateLabel(race) {
  const index=race.player.nextGate;
  if(index===0) return 'Start';
  if(index>=race.course.gates.length-1) return 'Finish';
  return (race.course===orbital ? 'Gate ' : 'CP ')+index;
}
function drawHud(p) {
  const player = race.player;
  if (race.course===orbital) {
    const b=player.vehicle, next=orbital.gates[player.nextGate];
    $('rocket-energy').value=b.energy;
    set('rocket-level',Math.round(b.energy)+'%');
    const surface=b.contactFrame ?? (b.attached ? b.wheels.find(w=>w.frame?.material==='magnetic')?.frame : null);
    const location=surface ? surface.id.replaceAll('-',' ') : player.deckContact ? 'On deck' : 'Free flight';
    const grip=b.attached ? 'Grip active' : b.grounded ? 'On wheels' : player.deckContact ? 'Chassis contact' : 'Airborne';
    set('rocket-surface',b.tick ? location : 'Starting grid');
    set('rocket-grip',b.tick ? grip : 'Ready');
    set('rocket-boost',b.boosting ? 'Boost firing' : b.energy>0 ? 'Boost ready' : 'Fuel empty');
    set('rocket-dodge',b.dodgeCooldown ? 'Dodge '+Math.ceil(b.dodgeCooldown/6)/10+' s' : 'Dodge ready');
    const gate=timingGateLabel(race);
    set('rocket-nav',player.missedGate ? gate+' missed' : next ? gate+' · '+Math.max(0,Math.round(next.s-player.distance))+' m' : gate);
    set('rocket-contact',player.contact ? 'Contact' : b.wheels.filter(w=>w.contact).length+' wheels');
  }
  if (player.nitro) {
    const n=player.nitro;
    $('nitro-energy').value=n.energy;
    set('nitro-level',Math.round(n.energy/1000)+'%');
    set('nitro-state',n.airborne ? 'Airborne' : n.boosting ? 'Boost active' : n.charging ? 'Drift charging' : n.energy ? 'Nitro ready' : 'Build charge');
    set('nitro-points',race.elapsedTicks<awardUntil ? '+'+lastAward+' landing · '+n.points+' pts' : n.points+' stunt pts');
    $('nitro-hud').dataset.boost=String(n.boosting);
  }
  set('position', player.position);
  showNearby(player);
  set('speed', Math.round(p.speed * 3.6));
  set('gear', p.gear < 0 ? 'R' : p.gear === 0 ? 'N' : p.gear);
  if (race.course.closed) set('lap', player.lap);
  else {
    set('lap', player.splitTicks.length);
    const metres = Math.max(0, race.course.length-Math.max(0,race.course===orbital ? player.distance : progress(player,race.course)));
    set('remaining', metres >= 1000 ? (metres/1000).toFixed(2)+' km' : Math.ceil(metres)+' m');
  }
  const splits=race.course.closed ? player.lapTicks : player.splitTicks;
  $('last-split').hidden = splits.length===0;
  if (splits.length) set('last-split',(race.course.closed ? 'Lap ' : 'Split ')+splits.length+'  '+formatTime(splits.at(-1)));
  set('timer', formatTime(player.elapsedTicks));
  $('revs').style.width = Math.min(100, p.rpm / 75) + '%';
  let message = '';
  if (race.course===orbital && player.finishTicks!==null && race.phase==='racing')
    message='Across the line · '+race.entrants.filter(e=>e.finishTicks!==null).length+' of 6 finished';
  else if (race.course===orbital && player.overturnedTicks>=15)
    message='Overturned · recovering (+3 s)';
  else if ((race.course===orbital || race.course===skyway) && race.phase==='racing' && player.missedGate) {
    const recover=input.source==='keyboard' ? (race.course===orbital ? 'R' : 'Press R') :
      input.source==='touch' ? 'Tap Recover' : 'Use Recover';
    message=timingGateLabel(race)+' missed · '+recover+' to retry (+3 s)';
  }
  else if (player.wrongWay) message = 'Wrong way';
  else if (player.recoveryCooldown > 0) message = 'Recovered  +3 s';
  else if (!race.course.closed && player.splitTicks.length && player.elapsedTicks-player.splitTicks.at(-1)<180) {
    message = 'CP ' + player.splitTicks.length + '  ·  ' + formatTime(player.splitTicks.at(-1));
  }
  else if (race.phase === 'racing' && player.lapTicks.length && player.elapsedTicks - player.lapStartTick < 180) {
    const n = player.lapTicks.length;
    message = (player.lap === 3 ? 'Final lap' : 'Lap '+n+' complete')+'  ·  '+formatTime(player.lapTicks.at(-1));
  }
  else if (race.phase === 'racing' && race.elapsedTicks < placeUntil) message = placeMessage;
  $('feedback').hidden = !message;
  set('feedback', message);
  drawMap(race.entrants);
  const light = race.phase === 'countdown' ? Math.ceil(race.countdownTicks / 60) : race.phase === 'racing' && player.elapsedTicks < 42 ? 'GO!' : '';
  $('signal').hidden = $('lights').hidden = !light;
  if (light) $('signal').dataset.light = light;
  set('lights', light);
}
function showNearby(player) {
  if (rival) {
    const target = race.entrants[rival.id];
    $('nearby').hidden = false;
    set('nearby','Rival #' + rival.number + ' · P' + target.position + (target.finishTicks === null ? '' : ' · Finished'));
    return;
  }
  let nearest = null, distance = 60;
  for (const other of race.entrants) {
    if (other === player || other.finishTicks !== null) continue;
    const metres = Math.hypot(other.current.x-player.current.x, other.current.z-player.current.z,
      race.course===orbital ? other.current.y-player.current.y : 0);
    if (metres < distance) { nearest = other; distance = metres; }
  }
  $('nearby').hidden = !nearest;
  if (nearest) set('nearby', '#' + nearest.number + ' ' + nearest.name + ' · ' + Math.round(distance) + ' m');
}

const poses = FIELD.map(driver => ({id:driver.id, compression:new Array(4)}));
const smoothFields = ['x','y','groundY','z','roll','pitch','speed','steering'];
const angles = ['yaw','wheelSpin'];
function render(alpha, elapsed) {
  for (const driver of race.entrants) {
    const b=driver.current,p=poses[driver.id];
    const a=race.course===orbital && driver.finishTicks!==null ? b : driver.previous;
    p.vx=driver.vehicle.velocity[0];
    p.vz=driver.vehicle.velocity[2];
    p.boosting=!!driver.nitro?.boosting;
    p.airborne=!!driver.nitro?.airborne;
    if (race.course===orbital) {
      p.orientation=quatInterpolate(a.orientation,b.orientation,alpha);
      p.boosting=driver.vehicle.boosting;
      p.attached=driver.vehicle.attached;
    }
    p.gear=b.gear;
    p.rpm=b.rpm;
    p.brake=b.brake;
    for (let wheel=0;wheel<4;wheel++) {
      p.compression[wheel]=a.compression[wheel]+(b.compression[wheel]-a.compression[wheel])*alpha;
    }
    p.finished = driver.finishTicks !== null;
    for (const key of smoothFields) p[key] = a[key] + (b[key]-a[key])*alpha;
    for (const key of angles) p[key] = a[key] + Math.atan2(Math.sin(b[key]-a[key]), Math.cos(b[key]-a[key]))*alpha;
  }
  scene.draw(poses,{mode:championship.visible ? 'menu' : phase(),camera,dt:elapsed,reducedEffects,reducedMotion:motion.matches || reducedEffects});
  if (!$('hud').hidden) drawHud(poses[PLAYER_ID]);
}
function frame(time) {
  const elapsed = lastTime === null ? 0 : Math.max(0, (time - lastTime) / 1000);
  lastTime = time;
  if ((!error || garage.visible) && !document.hidden) {
    // Read the effective preference before drawing, including after a missed
    // MediaQueryList change notification or a suspended browser tab.
    if (quality === 'auto') applyQuality();
    if ($('controller-dialog').open) controller.refresh();
    if (!driving() && document.hasFocus()) input.menu();
    if (championship.celebrating && sound && !modalOpen() && !audio.updateCelebration()) {
      sound = false;
      syncSound();
    }
    const alpha = driving() ? clock.advance(elapsed, fixedUpdate).alpha : 1;
    updatePanel();
    try { if (garage.visible) garage.render(pixelRatio); else render(alpha, elapsed); }
    catch (failure) {
      console.error(failure);
      graphicsError('Rendering stopped. Reload to initialise the graphics device again.');
    }
  }
  requestAnimationFrame(frame);
}
if (underground) {
  $('panel-copy').setAttribute('aria-live','polite');
  document.body.dataset.underground = underground.event.id;
}
initializeScene();
$('boot-note').hidden = true;
$('start').disabled = $('enter-woc').disabled = $('enter-garage').disabled = !!underground;
if (underground && !error) canvas.focus({preventScroll:true});
else if (!underground && location.hash === '#garage') $('enter-garage').click();
requestAnimationFrame(frame);
