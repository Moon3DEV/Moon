'use strict';
const invoke=window.__TAURI__.core.invoke,pet=document.getElementById('buddy');
let lastActivity=Date.now(),sleeping=false,start=null;
function refresh(){document.body.dataset.state=sleeping?'sleep':localStorage.getItem('buddy-work')==='true'?'working':localStorage.getItem('buddy-listen')==='true'?'listening':localStorage.getItem('buddy-playing')==='true'?'music':Date.now()-lastActivity>90000?'sleep':'idle';
  const now=window.sophieFace.shown(),awake=now.face==='sleepy'?'idle':now.face||'idle';
  window.sophieFace.draw({face:document.body.dataset.state==='sleep'&&awake==='idle'?'sleepy':awake,music:localStorage.getItem('buddy-playing')==='true'});
}
function wake(){lastActivity=Date.now();sleeping=false;refresh();}
window.addEventListener('storage',e=>{if(e.key==='buddy-rest'){wake();sleeping=e.newValue==='sleep';}refresh();});
window.addEventListener('sophie-face',refresh);window.addEventListener('buddy-show',wake);pet.onpointerenter=wake;
pet.onpointerdown=e=>{if(e.button===0){wake();start=[e.screenX,e.screenY];pet.setPointerCapture(e.pointerId);}};
pet.onpointermove=e=>{if(start&&Math.hypot(e.screenX-start[0],e.screenY-start[1])>4){start=null;invoke('move_window',{horizontal:false});}};
pet.onpointerup=pet.onpointercancel=()=>{start=null;};pet.ondblclick=()=>invoke('dock_buddy');
refresh();setInterval(refresh,3000);
