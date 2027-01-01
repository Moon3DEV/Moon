'use strict';
const byId = id => document.getElementById(id);
const pill = byId('pill');
localStorage.removeItem('session-timer');localStorage.removeItem('session-notes');localStorage.removeItem('session-timer-paused');
const tabs = Array.from(document.querySelectorAll('[role=tab]'));
const native = window.__TAURI__?.core.invoke;
let selected = 'music', deadline = 0, toastTimeout, lastShape = '';
let shapeRequest = null, shapeQueued = false;
let regionFrame = 0, displayMetrics = '';
const time = new Intl.DateTimeFormat('en-GB', {hour:'2-digit',minute:'2-digit'});

const geometryToggle = byId('island-geometry-toggle');
const geometryDebug = byId('island-geometry-debug');
const geometryMap = geometryDebug.querySelector('svg');
const pillSurface = byId('pill-surface');
const expandedFrame = byId('expanded');
const timerShortcut = byId('timer-shortcut');
timerShortcut.onclick = () => openFrame('timer');
byId('music-shortcut').onclick = () => openFrame('music');
let appliedRegions = [];
// Where the island is on its display: docked to an edge or a corner, or floating where it was dropped.
// Rust decides when a move ends (dock_island) and calls moonIslandDock; the island is then laid out
// against that side of the window. A floating island is laid out as the top or bottom dock, and the
// window follows it as far as the display allows; the page moves it the rest of the way (--float-shift),
// so it stays exactly where it was dropped. Opened, it moves back as far as its panel needs to fit.
// Docked at the bottom the whole island is mirrored, so its panels open upwards; on the left or right
// it stands upright (vertical). The window itself always stays on the display.
const DOCKS = ['top','bottom','left','right','top-left','top-right','bottom-left','bottom-right'];
const islandDock = () => document.body.dataset.dock || 'top';
const islandUp = () => document.body.hasAttribute('data-island-up');
const islandSide = () => document.body.hasAttribute('data-island-side');
function applyDock(dock, along) {
  if (!DOCKS.includes(dock)) dock = 'top';
  const side = dock === 'left' || dock === 'right';
  document.body.dataset.dock = dock;
  document.body.toggleAttribute('data-island-up', dock.startsWith('bottom'));
  document.body.toggleAttribute('data-island-side', side);
  document.body.toggleAttribute('data-island-corner', dock.includes('-'));
  // Corners use the far end of their edge; the island stops at the window's side.
  const at = dock.endsWith('-left') ? 0 : dock.endsWith('-right') ? 100000 : along;
  if (Number.isFinite(at)) pill.style.setProperty(side ? '--dock-y' : '--dock-x', at + 'px');
  pill.style.removeProperty(side ? '--dock-x' : '--dock-y');
}
let floatShift = 0;
const floating = () => localStorage.getItem('island-floating') === 'true';
// Moves a floating island by floatShift, as far as the window allows. Returns the distance moved.
function shiftIsland() {
  const now = parseFloat(pill.style.getPropertyValue('--float-shift')) || 0;
  if (!floatShift && !now) return 0;
  const box = pill.getBoundingClientRect(), top = box.top - now, bottom = box.bottom - now;
  const moved = Math.round(Math.max(4 - top, Math.min(innerHeight - 4 - bottom, floatShift)));
  if (moved !== now) pill.style.setProperty('--float-shift', moved + 'px');
  return moved;
}
window.moonIslandDock = (dock, along, top = null) => {
  applyDock(dock, along);
  localStorage.setItem('island-dock', islandDock());
  localStorage.setItem('island-floating', String(Number.isFinite(top)));
  if (Number.isFinite(along)) localStorage.setItem('island-along', String(along));
  pill.style.removeProperty('--float-shift');
  floatShift = Number.isFinite(top) ? Math.round(top - islandBox()[1]) : 0;
  localStorage.setItem('island-shift', String(floatShift));
  shiftIsland();
  placeDialogs();
  lastShape = '';
  followAnimation();
};
applyDock(localStorage.getItem('island-dock') || 'top', Number(localStorage.getItem('island-along')) || innerWidth / 2);
if (floating()) { floatShift = Number(localStorage.getItem('island-shift')) || 0; shiftIsland(); }
// As a floating island opens or grows it moves back just enough for its panel to fit, and its click
// region follows.
new ResizeObserver(() => { if (floatShift || pill.style.getPropertyValue('--float-shift')) { shiftIsland(); followAnimation(); } }).observe(pill);
// Open dialogs are in the top layer, outside the island, so each is placed to match the dock here.
// Across: centred on the island, stopping at the window's sides. On the left or right they keep
// their usual layout and sit beside the edge, level with the island.
// At the bottom each is mirrored around the window's middle line. Mirroring also reverses the order
// of the blocks under the dialog's header, so each block is moved back into its usual order,
// whatever layout (grid, flex or blocks) the dialog uses.
const dialogBlocks = new ResizeObserver(() => placeDialogs());
function placeDialogs() {
  const dock = islandDock(), side = islandSide();
  const x = parseFloat(pill.style.getPropertyValue('--dock-x')), y = parseFloat(pill.style.getPropertyValue('--dock-y'));
  for (const box of pill.querySelectorAll(':scope > dialog')) {
    const blocks = [...box.children].filter(el => el.localName !== 'svg' && el.localName !== 'header');
    if (!box.open) {
      for (const name of ['margin-left', 'top', 'transform-origin']) box.style.removeProperty(name);
      for (const el of blocks) el.style.removeProperty('translate');
      continue;
    }
    const width = box.offsetWidth, height = box.offsetHeight;
    const centre = dock.endsWith('left') ? 0 : dock.endsWith('right') ? innerWidth : Number.isFinite(x) ? x : innerWidth / 2;
    box.style.marginLeft = Math.round(Math.max(5, Math.min(innerWidth - width - 5, centre - width / 2))) + 'px';
    const shifted = Math.abs(parseFloat(pill.style.getPropertyValue('--float-shift')) || 0);
    if (side && Number.isFinite(y)) box.style.top = Math.round(Math.max(5, Math.min(innerHeight - height - 5, y - height / 2))) + 'px';
    // A floating island's dialog opens from where the island is (at the bottom, mirrored: from below it).
    else if (shifted) box.style.top = Math.round(Math.max(5, Math.min(innerHeight - height - 5, 5 + shifted))) + 'px';
    else box.style.removeProperty('top');
    if (!islandUp()) {
      box.style.removeProperty('transform-origin');
      for (const el of blocks) el.style.removeProperty('translate');
      continue;
    }
    if (!box.dataset.mirrorWatched) {
      box.dataset.mirrorWatched = '';
      for (const el of blocks) dialogBlocks.observe(el);
    }
    box.style.transformOrigin = '50% ' + (innerHeight / 2 - box.offsetTop) + 'px';
    const shown = blocks.filter(el => el.offsetParent === box && el.offsetHeight);
    const top = Math.min(...shown.map(el => el.offsetTop)), bottom = Math.max(...shown.map(el => el.offsetTop + el.offsetHeight));
    // In the mirrored dialog a block at [a, b] shows at the mirror of that span; shift it so the group keeps its order.
    for (const el of blocks) {
      if (!shown.includes(el)) { el.style.removeProperty('translate'); continue; }
      const shift = el.offsetTop + (el.offsetTop + el.offsetHeight) - top - bottom;
      el.style.translate = shift ? '0 ' + -shift + 'px' : '';
    }
  }
}
// The island's box in this page (left, top, right, bottom), sent so Rust can dock it where it was let go.
function islandBox() {
  const open = pill.dataset.mode === 'open' && expandedFrame.querySelector('header')?.offsetHeight;
  const box = (open ? expandedFrame.querySelector('header') : pillSurface).getBoundingClientRect();
  return [box.left, box.top, box.right, box.bottom];
}
function moveIsland(horizontal) {
  // The squish is for landing against an edge; a floating island is just put down.
  // A click (nothing moved) plays nothing. Along a side the island slides up and down.
  return native('move_window', {horizontal, vertical: islandSide(), island: islandBox()})
    .then(dock => { if (dock && !/^(still|float):/.test(dock)) squish(); }).catch(console.error);
}
function settleIsland() {
  if (!native) return Promise.resolve();
  return native('settle_island', {island: islandBox(), dock: islandDock(), floating: floating()}).catch(console.error);
}
// A short squash against the edge it docked to, then a spring back. The face follows a moment later
// with a little more give. The island only ever shrinks, so it stays inside its click region;
// the face has room to stretch inside it. Reduced motion halves it, and Off skips it.
function squish() {
  const level = document.body.dataset.motionLevel;
  if (level === 'off' || !pill.animate) return;
  const amount = level === 'reduced' ? .5 : 1, dock = islandDock(), side = islandSide(), corner = dock.includes('-');
  const ease = (across, down) => (1 - (1 - across) * amount).toFixed(3) + ' ' + (1 - (1 - down) * amount).toFixed(3);
  // Steps as [across, down] on screen; a vertical island squashes sideways instead.
  const steps = (squash, stretch, settle) => [[1, 1], squash, stretch, settle, [1, 1]]
    .map(([a, b]) => ({scale: side ? ease(b, a) : corner ? ease(Math.min(a, b), Math.min(a, b)) : ease(a, b)}));
  // The mirrored island's own top is the screen's bottom, so its origin stays at the top.
  pill.style.transformOrigin = side ? (dock === 'left' ? 'left center' : 'right center')
    : (corner ? (dock.endsWith('left') ? 'left' : 'right') : 'center') + ' top';
  const timing = {duration: 520, easing: 'cubic-bezier(.3,.7,.4,1)'};
  pill.animate(steps([.97, .8], [1, 1], [1, .96]), timing).finished.then(() => pill.style.removeProperty('transform-origin'), () => {});
  for (const face of pill.querySelectorAll('#compact > .moon-mark, #expanded > header .little-moon')) {
    if (face.getClientRects().length) face.animate(steps([1.3, .62], [.84, 1.2], [1.08, .94]), {...timing, duration: 620, delay: 60});
  }
}

function drawGeometry() {
  if (!geometryToggle.checked) return;
  const width = Math.round(innerWidth * devicePixelRatio);
  const height = Math.round(innerHeight * devicePixelRatio);
  const makeOutline = (x, y, w, h, radius, color, dashed) => {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const attributes = {x, y, width:w, height:h, rx:radius, fill:'none', stroke:color,
      'stroke-width':1.5, 'vector-effect':'non-scaling-stroke'};
    if (dashed) attributes['stroke-dasharray'] = '3 2';
    for (const [name,value] of Object.entries(attributes)) rect.setAttribute(name, value);
    return rect;
  };
  geometryMap.setAttribute('viewBox', `-6 -6 ${width+12} ${height+12}`);
  geometryMap.replaceChildren(
    makeOutline(0, 0, width, height, 0, '#f4c783', true),
    ...appliedRegions.map(([left,top,right,bottom,radius]) =>
      makeOutline(left, top, right-left, bottom-top, radius, '#5fe0b0', false))
  );
}

geometryToggle.checked = localStorage.getItem('moon-geometry-debug') === 'true';
function updateGeometryDebug() {
  const show = geometryToggle.checked;
  pill.toggleAttribute('data-geometry-debug', show);
  geometryDebug.hidden = !show;
  drawGeometry();
}
geometryToggle.addEventListener('change', () => {
  localStorage.setItem('moon-geometry-debug', String(geometryToggle.checked));
  updateGeometryDebug();
});
updateGeometryDebug();

let resolution, frameInset;
function applyDevicePixel() {
  const scale = devicePixelRatio;
  pill.style.setProperty('--device-pixel', `${1 / scale}px`);
  // Keep the antialiased edge inside the shell, including fractional DPI.
  const gutter = Number.isInteger(scale) ? 1 : 2;
  pill.style.setProperty('--raster-gutter', `${gutter / scale}px`);
  frameInset = (gutter + 1) / scale;
  resolution?.removeEventListener('change', onDisplayScale);
  resolution = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
  resolution.addEventListener('change', onDisplayScale, {once:true});
}
function onDisplayScale() {
  const metrics = `${devicePixelRatio}:${innerWidth}:${innerHeight}`;
  if (displayMetrics === metrics) return;
  displayMetrics = metrics;
  applyDevicePixel();
  lastShape = '';
  measureFrame();
  placeDialogs();
  followAnimation();
  settleIsland();
}
onDisplayScale();

function measureFrame() {
  const height = expandedFrame.offsetHeight;
  if (height) {
    const value = `${height + 2 * frameInset}px`;
    if (pill.style.getPropertyValue('--measured-height') !== value) {
      pill.style.setProperty('--measured-height', value);
    }
  }
}

async function syncShape() {
  if (!native) return;
  if (shapeRequest) {
    shapeQueued = true;
    return shapeRequest;
  }
  const dialogs = Array.from(pill.querySelectorAll('dialog[open]'))
    .filter(dialog => dialog.getClientRects().length);
  const elements = dialogs.length ? dialogs : [pillSurface];
  const surfaces = elements.flatMap(element => {
    const {left,top,right,bottom,width,height} = element.getBoundingClientRect();
    if (!width || !height) return [];
    const radius = Math.min(width/2, height/2, parseFloat(getComputedStyle(element).borderTopLeftRadius));
    // The ChatGPT account notice is a standalone modal, not a dropdown from
    // the island. Keep its native click region aligned with the painted panel.
    // Resting in a corner the island is an L: one arm along the edge, one down the side (moon-surface.js).
    const corner=element===pillSurface?window.moonSurface?.bent?.(element):null;
    if (corner) {
      // The outline's outer edge is 56px in. Leave room past it, or its soft edge is cut off, more so when the
      // display scale rounds it. The square holds the rounded inner corner (22px); the bit past the curve is clear.
      const arm=58,inner=arm+22,radius=22;
      return [[0,0,width,arm,radius],[0,0,arm,height,radius],[0,0,inner,inner,radius]].map(([x1,y1,x2,y2,r])=>{
        const [l,rr]=corner==='right'?[right-x2,right-x1]:[left+x1,left+x2];
        return islandUp()?[l,bottom-y2,rr,bottom-y1,r]:[l,top+y1,rr,top+y2,r];
      });
    }
    // An upright island is drawn as the level shape turned sideways (moon-surface.js).
    const side=element===pillSurface?window.moonSurface?.turned?.(element):null;
    const across=side?height:width,away=side?width:height;
    const bridge=element.id==='chatgpt-notice'?null:window.moonSurface?.bridge(element,away);
    if (bridge) {
      // Worked out as if level, from the handle: u across it, v away from it.
      // Leave antialiasing room on both sides of the SVG rim.
      const {cap,base,inset}=bridge,middle=across/2;
      const parts=[[inset,0,across-inset,cap+3,14],[middle-62,cap-2,middle+62,base+3,3],
        [0,base-2,across,away,Math.min(14,(away-base)/2)]];
      return parts.map(([u1,v1,u2,v2,radius])=>
        side==='left' ? [left+v1,top+u1,left+v2,top+u2,radius] :
        side==='right' ? [right-v2,top+u1,right-v1,top+u2,radius] :
        // A mirrored island has its handle at the bottom: mirror the click regions too.
        islandUp() ? [left+u1,bottom-v2,left+u2,bottom-v1,radius] : [left+u1,top+v1,left+u2,top+v2,radius]);
    }
    return [[left,top,right,bottom,radius]];
  });
  const key = JSON.stringify(surfaces.map(surface => surface.map(value => Math.round(value * devicePixelRatio)))) + ':' + devicePixelRatio;
  if (key === lastShape) return;
  shapeRequest = native('shape', {surfaces}).then(regions => {
    lastShape = key;
    appliedRegions = regions;
    drawGeometry();
  }).finally(() => {
    shapeRequest = null;
    if (shapeQueued) {
      shapeQueued = false;
      followAnimation();
    }
  });
  return shapeRequest;
}

function followAnimation() {
  if (!native || regionFrame) return;
  regionFrame = requestAnimationFrame(() => {
    regionFrame = 0;
    shiftIsland();
    if (pill.querySelector(':scope > dialog[open]')) placeDialogs();
    syncShape().catch(console.error);
  });
}

const toolsToggle = byId('tools-toggle');
toolsToggle.onclick = () => {
  const opening=toolsToggle.getAttribute('aria-expanded')!=='true';
  if(opening){mode('open');selectTab('ask');}
  toolsToggle.setAttribute('aria-expanded',String(opening));
  measureFrame();
  followAnimation();
};
function mode(next, focus = false, immediate = false) {
  clearTimeout(toastTimeout);
  pill.removeAttribute('data-preview');
  pill.removeAttribute('data-music-peek');
  pill.removeAttribute('data-standing');
  byId('midnight-preview').inert = true;
  pill.toggleAttribute('data-instant-mode', immediate);
  pill.toggleAttribute('data-collapsing', !immediate && next === 'idle' && pill.dataset.mode === 'open' &&
    document.body.dataset.motionLevel === 'full');
  if(next!=='open'){
    toolsToggle.setAttribute('aria-expanded','false');
    for(const box of document.querySelectorAll('dialog[open]'))box.close('cancel');
    document.activeElement?.blur?.();
    pill.removeAttribute('data-overlay');
  }
  pill.dataset.mode = next;
  for (const [name, id] of [['idle','compact'],['open','expanded'],['toast','toast']]) byId(id).inert = name !== next;
  if (focus) (next === 'open' ? toolsToggle : byId(next === 'idle' ? 'compact' : 'toast')).focus({preventScroll:true});
  followAnimation();
}

function selectTab(name, focus = false, forceMotion = false) {
  if (!focus) toolsToggle.setAttribute('aria-expanded','false');
  const changed=selected!==name;
  selected = name;
  pill.dataset.page=name;
  for (const tab of tabs) {
    const active = tab.id === 't-' + name;
    tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1;
    byId(tab.getAttribute('aria-controls')).hidden = !active;
    if (active && focus) tab.focus({preventScroll:true});
  }
  measureFrame();
  followAnimation();
  if(pill.dataset.mode==='open' && (changed||forceMotion))animateFrame(byId('p-'+name));
}
function moveTabFocus(event,tab){
  const index=tabs.indexOf(tab),count=tabs.length;
  const next={ArrowLeft:(index+count-1)%count,ArrowRight:(index+1)%count,Home:0,End:count-1}[event.key];
  if(next!==undefined){event.preventDefault();selectTab(tabs[next].id.slice(2),true);if(tabs[next].id==='t-wordle')void openWordGame();}
}
for (const tab of tabs) {
  tab.addEventListener('click', () => {
    selectTab(tab.id.slice(2));
    toolsToggle.focus({preventScroll:true});
  });
  tab.addEventListener('keydown', e => moveTabFocus(e,tab));
}
const openCompanion = () => openFrame('ask');
byId('compact').onclick = e => {
  const control=e.target.closest('button,input,textarea,select,[role=button]');
  if(control&&control!==e.currentTarget)return;
  if(canPreviewMusic())openMusic();
  else openFrame('ask');
};
let lastToastKind='info';
byId('toast-open').onclick = () => openFrame(lastToastKind==='reminder'?'ask':lastToastKind==='download'?'ask':'timer');
byId('toast-snooze').onclick=()=>window.sophiaAlerts?.snooze(3600000);
byId('toast-mute').onclick=()=>window.sophiaAlerts?.disableType(lastToastKind);
byId('close').onclick = () => mode('idle', true);
byId('quit').onclick = () => native ? native('quit') : mode('idle', true);
window.addEventListener('moon-open', openCompanion);
const outside = (immediate = false) => { if (['open','choose'].includes(pill.dataset.mode)) mode('idle',false,immediate); };
let blurTicket=0;
async function checkOutside(){
  const ticket=++blurTicket;
  await new Promise(resolve=>setTimeout(resolve,100));
  if(byId('skills-panel')?.open)return;
  if(ticket!==blurTicket||window.sophiaBusy||!['open','choose'].includes(pill.dataset.mode))return;
  const inside=native?await native('owns_focus').catch(()=>document.hasFocus()):document.hasFocus();
  if(ticket===blurTicket&&!window.sophiaBusy&&!inside)outside();
}
window.addEventListener('moon-blur',checkOutside);
window.addEventListener('blur',checkOutside);
window.addEventListener('focus',()=>{blurTicket++;followAnimation();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)followAnimation();});
document.addEventListener('pointerdown', e => { if (!pill.contains(e.target)) outside(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); mode('idle', true); }
  if (e.key === 'Enter' && [document.body, byId('compact')].includes(e.target) && pill.dataset.mode === 'idle') {
    e.preventDefault(); byId('compact').click();
  }
});
function toast(title, detail, kind='info') {
  const duration=kind==='timer'?10000:3200;
  lastToastKind=kind;byId('toast').dataset.kind=kind;
  byId('alert-title').textContent = title; byId('alert-detail').textContent = detail;
  byId('announce').textContent = title + '. ' + detail;
  if(pill.dataset.mode==='open' && (window.sophiaBusy || document.activeElement===byId('question') || document.querySelector('dialog[open]'))){byId('announce').textContent=title+' · '+detail;const note=document.createElement('div'),copy=document.createElement('span'),actions=document.createElement('span'),snooze=document.createElement('button'),mute=document.createElement('button');note.className='inline-alert';note.role='status';copy.textContent=title+' · '+detail;snooze.type=mute.type='button';snooze.textContent='Snooze';mute.textContent='Turn off';snooze.onclick=()=>{window.sophiaAlerts?.snooze();note.remove();};mute.onclick=()=>{window.sophiaAlerts?.disableType(kind);note.remove();};actions.append(snooze,mute);note.append(copy,actions);byId('pill-content').append(note);setTimeout(()=>note.remove(),duration);return;}
  mode('toast');animateFrame(byId('toast'));
  toastTimeout = setTimeout(() => mode('idle'), duration);
}
let pausedMillis=0,timerDuration=0;
localStorage.removeItem('session-timer-duration');
function changeTimer(action,duration=0){
  const now=Date.now();
  if(action==='start'&&Number.isFinite(duration)&&duration>0){
    deadline=now+duration;pausedMillis=0;
    timerDuration=duration;
    localStorage.setItem('session-timer-duration',String(duration));
  }else if(action==='stop'){
    deadline=pausedMillis=0;
  }else if(action==='pause'&&deadline>now){
    pausedMillis=deadline-now;deadline=0;
  }else if(action==='resume'&&pausedMillis){
    deadline=now+pausedMillis;pausedMillis=0;
  }
  if(deadline)localStorage.setItem('session-timer',String(deadline));
  else localStorage.removeItem('session-timer');
  if(pausedMillis)localStorage.setItem('session-timer-paused',String(pausedMillis));
  else localStorage.removeItem('session-timer-paused');
  renderTime();
  if(action==='start'&&Number.isFinite(duration)&&duration>0){
    window.sophieTimerStarted?.(duration);
  }
  const message=action==='stop'?'Timer stopped.':pausedMillis?'Timer paused.':deadline?'Timer running.':'There’s no active timer.';
  byId('announce').textContent=message;
  return message;
}
function timerCommand(command){
  const match=/^(stop|cancel|pause|resume|unpause|continue) (?:(?:all|the|my|this|current|all my|all the) )?(?:timers?|countdowns?)$/i.exec(command);
  if(!match)return false;
  const action=/^(stop|cancel)$/i.test(match[1])?'stop':/^pause$/i.test(match[1])?'pause':'resume';
  const message=changeTimer(action);
  if(!window.sophiaBusy&&selected==='ask')turn('assistant',message);
  else statusText(message);
  return true;
}
function renderTime() {
  const now = Date.now(), seconds = Math.max(0, Math.ceil((pausedMillis||deadline-now)/1000));
  const countdown = [Math.floor(seconds/60), seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  if (deadline && seconds === 0) { deadline = 0;localStorage.removeItem('session-timer');window.sophiaAlerts?.notify('timer','Timer finished','Your countdown is complete.',false,{showDuringFullscreen:true}); if (typeof turn === 'function') turn('assistant','Your timer is finished.'); }
  const active=!!(deadline||pausedMillis);
  if(!active&&timerDuration){
    timerDuration=0;
    localStorage.removeItem('session-timer-duration');
  }
  byId('p-timer').style.setProperty('--remaining',timerDuration?Math.min(1,seconds*1000/timerDuration):0);
  const clockValue = active ? countdown : time.format(now);
  if(byId('clock').textContent!==clockValue)byId('clock').textContent=clockValue;
  byId('compact').setAttribute('aria-label','Open '+(byId('compact-name').textContent || ASSISTANT_NAME)+', ' + (active ? countdown + ' remaining' : clockValue));
  byId('compact').classList.toggle('counting', active);
  if(byId('count').textContent!==countdown)byId('count').textContent=countdown;
  byId('stop').disabled=!active;
  const pause=byId('timer-pause');
  pause.disabled=!active;
  const label=pausedMillis?'Resume':'Pause';
  if(pause.textContent!==label)pause.textContent=label;
  timerShortcut.hidden=!active;
  if(timerShortcut.textContent!==countdown)timerShortcut.textContent=countdown;
}
document.querySelectorAll('[data-min]').forEach(button => button.onclick = () => {
  const mins = Number(button.dataset.min);
  changeTimer('start',mins*60000);openFrame('timer',false);
});
byId('stop').onclick=()=>changeTimer('stop');
byId('timer-pause').onclick=()=>changeTimer(pausedMillis?'resume':'pause');
byId('note-form').onsubmit = e => {
  e.preventDefault();
  const field = byId('note'), value = field.value.trim();
  if (!value) return;
  addSessionNote(value);field.value='';byId('announce').textContent='Note added';field.focus();
};
function addSessionNote(value){
  const item = document.createElement('li'),check=document.createElement('input');
  check.type='checkbox';check.setAttribute('aria-label','Mark note complete');
  check.onchange=saveSessionNotes;
  item.append(check,document.createTextNode(value));
  byId('note-list').prepend(item);saveSessionNotes();byId('notes-empty').hidden=true;
}
function saveSessionNotes(){
  const notes=[...byId('note-list').children].map(el=>({text:el.textContent,done:el.firstChild.checked}));
  localStorage.setItem('session-notes',JSON.stringify(notes));
}
byId('personality').textContent = window.moonPersonality.introduction;
deadline=Number(localStorage.getItem('session-timer'))||0;renderTime(); setInterval(renderTime,250);

async function align() {
  if (!native) return;
  await native('anchor'); await settleIsland(); await syncShape();
}
async function boot() {
  if (!native) return;
  await align();
  await native('reveal');
  window.addEventListener('moon-scale', onDisplayScale);
  window.addEventListener('resize', onDisplayScale);

}
boot().catch(console.error);
const shapeObserver = new ResizeObserver(followAnimation);
shapeObserver.observe(pillSurface);
shapeObserver.observe(expandedFrame.querySelector('header'));
new ResizeObserver(measureFrame).observe(expandedFrame);
pill.addEventListener('transitionend', event => {
  if (event.target !== pill) return;
  if (event.propertyName === '--pill-width') pill.removeAttribute('data-collapsing');
  followAnimation();
});
for (const box of pill.querySelectorAll('dialog')) shapeObserver.observe(box);
// ResizeObserver doesn't see the transform of a dialog opening. Reconcile
// the native hit region once it settles, including a change to reduced motion.
for (const name of ['animationend', 'animationcancel']) {
  pill.addEventListener(name, event => {
    if (event.target.matches('dialog[open]')) followAnimation();
  });
}
new MutationObserver(records => {
  const dialogs = records.map(record => record.target).filter(element => element.matches('dialog'));
  if (!dialogs.length) return;
  placeDialogs();
  for (const box of dialogs) shapeObserver.observe(box);
  followAnimation();
}).observe(pill, {subtree:true, attributes:true, attributeFilter:['open']});

// Windows handles the pointer capture for cross-monitor moves.
let pull=null;
function dragHeader(e){
  if(e.button!==0 || e.target.closest('button,input,textarea,select'))return;
  // The gaps between the icons grab too: upright on a side they are most of the handle.
  if(e.target!==e.currentTarget&&!e.target.closest('#frame-title,#sheet-name,.little-moon')&&!e.target.matches('#quick-links,.window-actions'))return;
  e.preventDefault();moveIsland(localStorage.getItem('island-movement')!=='free');
}
document.querySelector('#expanded>header').addEventListener('pointerdown',dragHeader);
// The song card and the open page's empty space move the island too (a drag past 4px; a click still clicks).
const grabsIsland=(handle,target)=>handle!==expandedFrame||target===handle||!target.closest('#expanded>header')&&(!!target.closest('#p-music .track-head')||
  pill.hasAttribute('data-music-peek')&&!target.closest('#song-progress,.track-time,.lyrics,[role=slider]'));
for (const handle of [byId('compact'), byId('preview-main'), expandedFrame]) {
  let dragStart=null,suppressClick=false;
  handle.addEventListener('pointerdown',e=>{
    const control=e.target.closest('button,input,textarea,select,a,[role=button],[contenteditable]');
    if(e.button!==0||control&&control!==handle||!grabsIsland(handle,e.target))return;
    dragStart=[e.screenX,e.screenY];pull=dragStart;suppressClick=false;
    // Not the page: capturing there would send the song card's click to the page instead.
    if(handle!==expandedFrame)handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove',e=>{
    if(!dragStart || !(e.buttons&1) || Math.hypot(e.screenX-dragStart[0],e.screenY-dragStart[1])<4)return;
    dragStart=pull=null;suppressClick=true;
    if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);
    moveIsland(localStorage.getItem('island-movement')!=='free');
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(event,()=>{dragStart=pull=null;});
  handle.addEventListener('click',e=>{if(suppressClick&&e.detail){e.stopImmediatePropagation();suppressClick=false;}},true);
}
const toolChannel=new BroadcastChannel('sophie-tools');
toolChannel.onmessage=({data})=>{
  if([0,5,10,25].includes(data?.timer)){
    changeTimer(data.timer?'start':'stop',data.timer*60000);
  }else if(['pause','resume'].includes(data?.timerAction))changeTimer(data.timerAction);
  else if(typeof data?.note==='string'&&data.note.trim()&&data.note.length<=300)addSessionNote(data.note.trim());
  else if(Number.isInteger(data?.noteIndex)&&typeof data.done==='boolean'){
    const row=byId('note-list').children[data.noteIndex];
    if(row&&row.textContent===data.expected){row.firstChild.checked=data.done;saveSessionNotes();}
  }
};

// Dragging the island must move it, never drag its text out as a ghost (the clock stuck to the mouse).
document.addEventListener('dragstart',event=>{
  const at=event.target?.nodeType===3?event.target.parentElement:event.target;
  if(at?.closest?.('#pill')&&!at.closest('input,textarea,[contenteditable]'))event.preventDefault();
});
