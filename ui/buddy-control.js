'use strict';
let buddyVisible=false;
new MutationObserver(()=>{localStorage.setItem('buddy-work',String(pill.hasAttribute('data-working')));localStorage.setItem('buddy-listen',String(pill.hasAttribute('data-listening')));}).observe(pill,{attributes:true,attributeFilter:['data-working','data-listening']});
async function setBuddy(action){
  if(action==='show yourself'||action==='hide yourself'){
    const show=action==='show yourself';
    localStorage.setItem('buddy-playing',String(!!window.currentTrack?.playing));
    await native('buddy',{show});buddyVisible=show;recordAction(action,show?'Buddy shown':'Buddy hidden');void restartMusic();
  }else if(buddyVisible){
    localStorage.setItem('buddy-rest',action==='go to sleep'?'sleep':String(Date.now()));
  }
}
