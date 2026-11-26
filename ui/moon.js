'use strict';
const byId = id => document.getElementById(id);
const pill = byId('pill');
localStorage.removeItem('session-timer');localStorage.removeItem('session-notes');
const tabs = Array.from(document.querySelectorAll('[role=tab]'));
const native = window.__TAURI__?.core.invoke;
let selected = 'music', deadline = 0, toastTimeout, lastShape = '', updatingShape = false;
let animationFrame, animateUntil = 0, nextSample=0;
const time = new Intl.DateTimeFormat('en-GB', {hour:'2-digit',minute:'2-digit'});

async function syncShape() {
  if (!native || updatingShape) return;
  updatingShape = true;
  try {
    const surface=document.querySelector("#skills-panel[open],#settings[open]")||pill;
    const {left, top, width, height} = surface.getBoundingClientRect();
    const radius = Math.min(width/2,height/2,parseFloat(getComputedStyle(surface).borderTopLeftRadius));
    const args = {left, top, width, height, radius, pixelRatio:devicePixelRatio};
    const key = Object.values(args).map(v => Math.round(v*devicePixelRatio)).join(',') + ':' + devicePixelRatio;
    if (key !== lastShape) {
      await native('shape', args);
      lastShape = key;
    }
  } finally { updatingShape = false; }
}

function followAnimation() {
  cancelAnimationFrame(animationFrame);
  animateUntil = performance.now() + 680;
  function frame() {
    const now=performance.now();
    if(now>=nextSample || now>=animateUntil){syncShape().catch(console.error);nextSample=now+14;}
    if (now < animateUntil || updatingShape) animationFrame = requestAnimationFrame(frame);
  }
  frame();
}

function mode(next, focus = false) {
  clearTimeout(toastTimeout);
  if(next!=='open'){
    for(const box of document.querySelectorAll('dialog[open]'))box.close('cancel');
    document.activeElement?.blur?.();
    pill.removeAttribute('data-overlay');
  }
  pill.dataset.mode = next;
  for (const [name, id] of [['idle','compact'],['open','expanded'],['toast','toast']]) byId(id).inert = name !== next;
  if (focus) (next === 'open' ? byId('t-' + selected) : byId(next === 'idle' ? 'compact' : 'toast')).focus({preventScroll:true});
  followAnimation();
}

function selectTab(name, focus = false, forceMotion = false) {
  const changed=selected!==name;
  selected = name;
  pill.dataset.page=name;
  for (const tab of tabs) {
    const active = tab.id === 't-' + name;
    tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1;
    byId(tab.getAttribute('aria-controls')).hidden = !active;
    if (active && focus) tab.focus();
  }
  if(pill.dataset.mode==='open' && (changed||forceMotion))animateFrame(byId('p-'+name));
}
for (const [index, tab] of tabs.entries()) {
  tab.addEventListener('click', () => selectTab(tab.id.slice(2)));
  tab.addEventListener('keydown', e => {
    const next = {ArrowLeft:(index+3)%4,ArrowRight:(index+1)%4,Home:0,End:3}[e.key];
    if (next !== undefined) { e.preventDefault(); selectTab(tabs[next].id.slice(2),true); }
  });
}
const openCompanion = () => openFrame('ask');
byId('compact').onclick = () => openFrame('ask');
byId('toast').onclick = () => openFrame(byId('alert-title').textContent==='Reminder'?'ask':'timer');
byId('close').onclick = () => mode('idle', true);
byId('quit').onclick = () => native ? native('quit') : mode('idle', true);
window.addEventListener('moon-open', openCompanion);
const outside = () => { if ((['open','choose'].includes(pill.dataset.mode))) mode('idle'); };
let blurTicket=0;
async function checkOutside(){
  const ticket=++blurTicket;
  await new Promise(resolve=>setTimeout(resolve,100));
  if(byId('skills-panel')?.open)return;
  if(ticket!==blurTicket||!['open','choose'].includes(pill.dataset.mode))return;
  const inside=native?await native('owns_focus').catch(()=>document.hasFocus()):document.hasFocus();
  if(ticket===blurTicket&&!inside)outside();
}
window.addEventListener('moon-blur',checkOutside);
window.addEventListener('blur',checkOutside);
window.addEventListener('focus',()=>blurTicket++);
document.addEventListener('pointerdown', e => { if (!pill.contains(e.target)) outside(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); mode('idle', true); }
  if (e.key === 'Enter' && [document.body, byId('compact')].includes(e.target) && pill.dataset.mode === 'idle') {
    e.preventDefault(); openFrame('ask');
  }
});
function toast(title, detail) {
  byId('alert-title').textContent = title; byId('alert-detail').textContent = detail;
  byId('announce').textContent = title + '. ' + detail;
  if(pill.dataset.mode==='open' && (window.sophiaBusy || document.activeElement===byId('question') || document.querySelector('dialog[open]'))){byId('announce').textContent=title+' · '+detail;const note=document.createElement('div');note.className='inline-alert';note.role='status';note.textContent=title+' · '+detail;pill.append(note);setTimeout(()=>note.remove(),3200);return;}
  mode('toast');animateFrame(byId('toast'));
  toastTimeout = setTimeout(() => mode('idle'), 3200);
}
function renderTime() {
  const now = Date.now(), seconds = Math.max(0, Math.ceil((deadline-now)/1000));
  const countdown = [Math.floor(seconds/60), seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  if (deadline && seconds === 0) { deadline = 0; {localStorage.removeItem('session-timer');toast('Time’s up', 'Your countdown has finished.');} }
  byId('clock').textContent = deadline ? countdown : time.format(now);
  byId('compact').setAttribute('aria-label','Open '+ASSISTANT_NAME+', ' + (deadline ? countdown + ' remaining' : time.format(now)));
  byId('compact').classList.toggle('counting', !!deadline);
  byId('count').textContent = countdown; byId('stop').disabled = !deadline;
}
document.querySelectorAll('[data-min]').forEach(button => button.onclick = () => {
  const mins = Number(button.dataset.min);
  deadline = Date.now() + mins*60000; localStorage.setItem('session-timer',String(deadline));renderTime();openFrame('timer',false);
});
byId('stop').onclick = () => { deadline=0;localStorage.removeItem('session-timer');renderTime(); byId('announce').textContent='Timer stopped'; };
byId('note-form').onsubmit = e => {
  e.preventDefault();
  const field = byId('note'), value = field.value.trim();
  if (!value) return;
  addSessionNote(value);field.value='';byId('announce').textContent='Note added';field.focus();
};
function addSessionNote(value){
  const item = document.createElement('li'); item.textContent = value;
  byId('note-list').prepend(item);localStorage.setItem('session-notes',JSON.stringify([...byId('note-list').children].map(el=>el.textContent))); byId('notes-empty').hidden=true;
}
byId('personality').textContent = window.moonPersonality.introduction;
deadline=Number(localStorage.getItem('session-timer'))||0;renderTime(); setInterval(renderTime,250);

async function align() {
  if (!native) return;
  await native('anchor'); await syncShape();
}
async function boot() {
  if (!native) return;
  await align();
  await native('reveal');
  window.addEventListener('moon-scale', () => { lastShape=''; followAnimation(); });
  window.addEventListener('resize', followAnimation);

}
boot().catch(console.error);
// Modal, transcript and feedback changes also resize the pill without changing mode.
new ResizeObserver(()=>{syncShape().catch(console.error);}).observe(pill);

// Windows handles the pointer capture for cross-monitor moves.
let pull=null;
function dragHeader(e){
  if(e.button!==0 || e.target.closest('button,input,textarea,select'))return;
  e.preventDefault();native('move_window',{horizontal:localStorage.getItem('island-movement')!=='free'}).catch(console.error);
}
document.querySelector('#expanded>header').addEventListener('pointerdown',dragHeader);
const handle=byId('compact');
handle.title='Click to write · drag to move';
let dragStart=null,suppressClick=false;
handle.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  dragStart=[e.screenX,e.screenY];pull=dragStart;suppressClick=false;
  handle.setPointerCapture(e.pointerId);
});
handle.addEventListener('pointermove',e=>{
  if(!dragStart || !(e.buttons&1) || Math.hypot(e.screenX-dragStart[0],e.screenY-dragStart[1])<4)return;
  dragStart=pull=null;suppressClick=true;
  if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);
  native('move_window',{horizontal:localStorage.getItem('island-movement')!=='free'}).catch(console.error);
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(event,()=>{dragStart=pull=null;});
handle.addEventListener('click',e=>{if(suppressClick&&e.detail){e.stopImmediatePropagation();suppressClick=false;}},true);
const toolChannel=new BroadcastChannel('sophie-tools');
toolChannel.onmessage=({data})=>{
  if([0,5,10,25].includes(data?.timer)){
    deadline=data.timer?Date.now()+data.timer*60000:0;
    localStorage.setItem('session-timer',String(deadline));renderTime();
  }else if(typeof data?.note==='string'&&data.note.trim()&&data.note.length<=300)addSessionNote(data.note.trim());
};
