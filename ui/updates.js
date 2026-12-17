'use strict';
// GitHub sign-in, downloads and checks happen in Rust (updates.rs). This file only shows them.

const updateButton=byId('check-updates'),updateStatus=byId('update-status'),updateNote=byId('update-note');
const updateCopy=byId('update-copy'),updateCancel=byId('update-cancel'),updateUndo=byId('update-undo'),updateDisconnect=byId('update-disconnect');
const updateNotice=byId('update-notice');
const updatePage='https://github.com/Moon3DEV/Moon/releases/latest';
let updateInfo=null,updateUndoing=false;

native('moon_version').then(version=>{
  byId('moon-version').textContent=version;
}).catch(()=>{
  byId('moon-version').textContent='Unavailable';
});

// Why Moon should not restart right now, or an empty string.
function updateBlocked(){
  if(window.sophiaBusy||agentRunning||desktopJob||pendingJob)return 'Moon is working on a task. Restart when it is finished.';
  if(deadline||pausedMillis)return 'A timer is running and would stop. Restart when it is finished.';
  return '';
}
const updateAutomatic=()=>!!(updateInfo?.configured&&updateInfo.installed);

function showUpdate(info){
  updateInfo=info;
  const automatic=updateAutomatic(),phase=info.phase,signingIn=phase==='signin';
  const working=['signin','checking','downloading','installing'].includes(phase);
  updateButton.disabled=working;
  updateButton.textContent=!automatic?'Check for updates':phase==='ready'?'Restart now':info.connected?'Check for updates':'Connect GitHub';
  updateNote.textContent=!automatic?'New versions are private downloads on GitHub.':info.connected?'Moon checks every few hours and asks before it restarts.':'Connect GitHub once to get new versions automatically.';
  updateCopy.hidden=updateCancel.hidden=!(automatic&&signingIn&&info.code);
  updateCopy.textContent='Copy '+info.code;
  updateDisconnect.hidden=!automatic||!info.connected||working;
  updateUndo.hidden=!automatic||!info.previous||working;
  updateUndo.textContent='Go back to '+info.previous;
  if(!automatic)return;
  updateStatus.textContent=phase==='downloading'?`${info.message} ${info.percent}%`:
    signingIn&&info.code?`${info.message} Code: ${info.code}`:
    info.message||(info.connected?'Moon will check soon.':'You sign in on GitHub’s own page. Moon can then only read this project.');
}

async function refreshUpdate(){
  try{showUpdate(await native('update_status'));}
  catch{return;}
  announceUpdate();
}
async function updateAction(action){
  try{await native('update_action',{action});}
  catch(error){updateStatus.textContent=String(error?.message||error);}
}

// Tell the person once per version. While Moon is closed, only a short message appears.
function announceUpdate(){
  if(!updateAutomatic()||updateInfo.phase!=='ready'||!updateInfo.latest)return;
  if(localStorage.getItem('moon-update-later')===updateInfo.latest)return;
  if(pill.dataset.mode==='open'){askToRestart();return;}
  if(pill.dataset.mode!=='idle'||localStorage.getItem('moon-update-told')===updateInfo.latest||updateBlocked())return;
  const version=updateInfo.latest;
  native('fullscreen_active').catch(()=>true).then(full=>{
    if(full||pill.dataset.mode!=='idle')return;
    localStorage.setItem('moon-update-told',version);
    toast('Moon '+version+' is ready','Open Moon to restart and update.');
  });
}
function askToRestart(){
  if(updateBlocked()||byId('question').value.trim()||document.querySelector('dialog[open]'))return;
  openUpdateNotice(false);
}
function openUpdateNotice(undo){
  updateUndoing=undo;
  byId('update-title').textContent=undo?`Go back to Moon ${updateInfo.previous}?`:`Moon ${updateInfo.latest} is ready`;
  byId('update-detail').textContent=undo?'Moon restarts and installs the earlier version. Your settings stay.':'Moon closes for about half a minute, updates and opens again. Your settings stay.';
  byId('update-now').textContent=undo?'Go back':'Restart now';
  byId('update-later').textContent=undo?'Cancel':'Later';
  updateNotice.showModal();
}
byId('update-now').onclick=()=>{
  const blocked=updateBlocked();
  if(blocked){byId('update-detail').textContent=blocked;return;}
  updateNotice.close();
  return updateAction(updateUndoing?'undo':'install');
};
byId('update-later').onclick=()=>updateNotice.close();
// Escape and closing Moon count as Later too. The button in Settings stays available.
updateNotice.addEventListener('close',()=>{
  if(!updateUndoing&&updateInfo?.latest)localStorage.setItem('moon-update-later',updateInfo.latest);
});

updateCopy.onclick=async()=>{
  try{await navigator.clipboard.writeText(updateInfo.code);updateCopy.textContent='Copied';}
  catch{updateStatus.textContent='Could not copy. Type this code: '+updateInfo.code;}
};
updateCancel.onclick=()=>updateAction('cancel');
updateDisconnect.onclick=()=>updateAction('disconnect');
updateUndo.onclick=()=>{
  const blocked=updateBlocked();
  if(blocked)updateStatus.textContent=blocked;else openUpdateNotice(true);
};

async function openUpdatePage(){
  updateButton.disabled=true;
  updateStatus.textContent='Opening the newest Moon version…';
  try{
    launchTarget='Open Moon’s private download page to check for a newer version';
    if(!await consent('Open apps')){
      updateStatus.textContent='Update check cancelled.';
      return;
    }
    await native('launch',{target:updatePage,confirmed:true,operation:null});
    updateStatus.textContent='The newest version opened in your browser. Sign in to GitHub if needed, compare the version number, then download Moon-x64-Setup.exe.';
  }catch(error){
    updateStatus.textContent=String(error?.message||error);
  }finally{
    updateButton.disabled=false;
  }
}
updateButton.addEventListener('click',()=>{
  if(!updateAutomatic())return openUpdatePage();
  if(updateInfo.phase==='ready'){
    const blocked=updateBlocked();
    if(blocked){updateStatus.textContent=blocked;return;}
    return updateAction('install');
  }
  return updateAction(updateInfo.connected?'check':'connect');
});

window.addEventListener('moon-update',refreshUpdate);
new MutationObserver(()=>{if(pill.dataset.mode==='open')announceUpdate();}).observe(pill,{attributes:true,attributeFilter:['data-mode']});
refreshUpdate();
