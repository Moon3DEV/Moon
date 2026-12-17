'use strict';

const sophiaAppearanceTools={
  motionLevel(saved,systemReduced=false){return saved==='off'?'off':saved==='reduced'||systemReduced?'reduced':'full';},
  theme(saved){return ['blue','violet','teal'].includes(saved)?saved:'blue';},
  states:['idle','listening','thinking','working','needs-me','error','replying']
};
if(typeof window!=='undefined')window.sophiaAppearanceTools=sophiaAppearanceTools;
const frameAnimations=new WeakMap();
const motionChoice=document.getElementById('sophia-motion-level');
const themeChoice=document.getElementById('sophia-theme');
const reducedPreference=matchMedia('(prefers-reduced-motion: reduce)');
function applyAppearance(){
  const savedMotion=localStorage.getItem('sophia-motion-level')||'full';
  const level=sophiaAppearanceTools.motionLevel(savedMotion,reducedPreference.matches);
  document.body.dataset.motionLevel=level;
  const theme=sophiaAppearanceTools.theme(localStorage.getItem('sophia-theme'));
  document.body.dataset.theme=theme;
  if(motionChoice)motionChoice.value=savedMotion;if(themeChoice)themeChoice.value=theme;
}
motionChoice?.addEventListener('change',()=>{localStorage.setItem('sophia-motion-level',motionChoice.value);applyAppearance();});
themeChoice?.addEventListener('change',()=>{localStorage.setItem('sophia-theme',themeChoice.value);applyAppearance();});
reducedPreference.addEventListener?.('change',applyAppearance);
window.addEventListener('sophia-preferences-changed',e=>{if(!e.detail?.key||['sophia-theme','sophia-motion-level'].includes(e.detail.key))applyAppearance();});
window.addEventListener('storage',e=>{if(!e.key||['sophia-theme','sophia-motion-level'].includes(e.key))applyAppearance();});
applyAppearance();
window.setSophiaCoreState=(state,caption)=>{
  // An approval outside a request ends in "thinking" with nothing running: do not leave the face thinking.
  const calm=state==='idle'||state==='thinking'&&!window.sophiaBusy;
  window.sophieFace?.set({mood:calm?(document.getElementById('pill')?.hasAttribute('data-listening')?'listening':'idle'):state});
  const core=document.getElementById('sophia-core'),text=document.getElementById('core-caption');if(!core)return;
  if(!sophiaAppearanceTools.states.includes(state))state='idle';
  if(core.dataset.state!==state)core.dataset.state=state;
  if(text&&caption&&text.textContent!==caption)text.textContent=caption;
  const wrap=document.getElementById('core-wrap');
  if(wrap)wrap.hidden=state==='idle'||state==='replying';
};
let coreErrorTimer=0,coreErrorUntil=0;
function restoreCoreError(){
  clearTimeout(coreErrorTimer);
  coreErrorTimer=setTimeout(()=>{
    const core=document.getElementById('sophia-core');
    if(core?.dataset.state!=='error')return;
    if(window.sophiaBusy){coreErrorTimer=setTimeout(restoreCoreError,150);return;}
    window.setSophiaCoreState('idle','Ready when you are');
  },Math.max(0,coreErrorUntil-Date.now()));
}
window.flashSophiaCoreError=(caption='That action did not work')=>{
  window.setSophiaCoreState('error',caption);coreErrorUntil=Date.now()+650;restoreCoreError();
};
document.addEventListener('visibilitychange',()=>document.body.toggleAttribute('data-page-hidden',document.hidden));
function animateFrame(element){
  if(!element || document.body.dataset.motionLevel!=='full')return;
  frameAnimations.get(element)?.cancel();
  frameAnimations.set(element,element.animate(
    [{opacity:.4,transform:'translateY(5px) scale(.985)'},{opacity:1,transform:'none'}],
    {duration:240,easing:'cubic-bezier(.2,.85,.25,1)'}
  ));
}

function animateSettingsSurface(dialog,closing=false){
  return dialog.animate(closing?[{opacity:1},{opacity:.58}]:[{opacity:.64},{opacity:1}],{
    duration:closing?125:175,easing:'ease-out',fill:closing?'forwards':'none'
  });
}
