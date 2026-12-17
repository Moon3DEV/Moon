'use strict';

const updateButton=byId('check-updates');
const updateStatus=byId('update-status');
const updatePage='https://github.com/Moon3DEV/Moon/releases/latest';

native('moon_version').then(version=>{
  byId('moon-version').textContent=version;
}).catch(()=>{
  byId('moon-version').textContent='Unavailable';
});

updateButton.addEventListener('click',async()=>{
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
});
