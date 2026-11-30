'use strict';

const updateButton=byId('check-updates');
const updateStatus=byId('update-status');
const updateWorkflow='https://github.com/Moon3DEV/Moon/actions/workflows/build-windows.yml';

native('moon_version').then(version=>{
  byId('moon-version').textContent=version;
}).catch(()=>{
  byId('moon-version').textContent='Unavailable';
});

updateButton.addEventListener('click',async()=>{
  updateButton.disabled=true;
  updateStatus.textContent='Opening the private Moon build page…';
  try{
    launchTarget='Open Moon’s private GitHub Actions page to check for a newer build';
    if(!await consent('Open apps')){
      updateStatus.textContent='Update check cancelled.';
      return;
    }
    await native('launch',{target:updateWorkflow,confirmed:true,operation:null});
    updateStatus.textContent='GitHub Actions opened in your browser. Sign in if needed, then download Sophia-Windows-Installer from the latest successful run.';
  }catch(error){
    updateStatus.textContent=String(error?.message||error);
  }finally{
    updateButton.disabled=false;
  }
});
