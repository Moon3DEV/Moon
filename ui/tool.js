'use strict';
const byId=id=>document.getElementById(id);
async function initTool(){
  const api=window.__TAURI__,frame=api.webviewWindow.getCurrentWebviewWindow().label.slice(5);
  if(!['chess','calculator','notes','timer'].includes(frame))throw Error('Unknown tool');
  const title=frame[0].toUpperCase()+frame.slice(1);
  document.title=title+' · Sophie';document.body.dataset.frame=frame;
  document.querySelector('header strong').textContent=title;
  byId('dismiss').onclick=()=>api.core.invoke('close_player');
  document.onkeydown=e=>{if(e.key==='Escape')byId('dismiss').click();};
  document.querySelector('header').onpointerdown=e=>{if(e.button===0&&!e.target.closest('button'))api.core.invoke('move_window',{horizontal:false});};
  const html=await (await fetch('index.html')).text();
  const panel=new DOMParser().parseFromString(html,'text/html').getElementById('p-'+frame);
  byId('surface').append(panel);panel.hidden=false;
  animateFrame(panel);
  if(frame==='chess'||frame==='calculator'){await import('./'+frame+'.js');return;}
  const channel=new BroadcastChannel('sophie-tools');
  if(frame==='timer'){
    document.querySelectorAll('[data-min]').forEach(button=>button.onclick=()=>channel.postMessage({timer:Number(button.dataset.min)}));
    byId('stop').onclick=()=>channel.postMessage({timer:0});
    const paused=()=>Number(localStorage.getItem('session-timer-paused'));
    byId('timer-pause').onclick=()=>channel.postMessage({timerAction:paused()?'resume':'pause'});
    const tick=()=>{
      const secs=Math.max(0,Math.ceil((paused()||Number(localStorage.getItem('session-timer'))-Date.now())/1000));
      const duration=Number(localStorage.getItem('session-timer-duration'));
      panel.style.setProperty('--remaining',duration>0?Math.min(1,secs*1000/duration):0);
      byId('timer-pause').disabled=!secs;
      byId('timer-pause').textContent=paused()?'Resume':'Pause';
      byId('stop').disabled=!secs;byId('count').textContent=[Math.floor(secs/60),secs%60].map(n=>String(n).padStart(2,'0')).join(':');};
    tick();setInterval(tick,250);
  }else{
    function render(){
      const notes=JSON.parse(localStorage.getItem('session-notes')||'[]');
      byId('notes-empty').textContent='Notes stay here until you quit Sophie.';
      byId('notes-empty').hidden=!!notes.length;
      byId('note-list').replaceChildren(...notes.map((note,noteIndex)=>{
        const li=document.createElement('li'),check=document.createElement('input');
        check.type='checkbox';check.checked=!!note.done;check.setAttribute('aria-label','Mark note complete');
        check.onchange=()=>channel.postMessage({noteIndex,expected:note.text,done:check.checked});
        li.append(check,document.createTextNode(note.text));return li;
      }));
    }
    render();window.addEventListener('storage',render);
    byId('note-form').onsubmit=e=>{e.preventDefault();const field=byId('note');if(field.value.trim())channel.postMessage({note:field.value.trim()});field.value='';};
  }
}
initTool().catch(e=>byId('surface').textContent=String(e));
