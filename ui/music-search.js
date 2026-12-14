'use strict';

const ytdlpPreferenceKey='sophia-music-ytdlp.v1';
function createMusicSearch(storage,nativeCall){
  const enabled=()=>storage.getItem(ytdlpPreferenceKey)==='true';
  return {
    enabled,
    saveEnabled:value=>storage.setItem(ytdlpPreferenceKey,value?'true':'false'),
    async search(query,limit=8){
      if(!enabled())return {items:[],skipped:true};
      return nativeCall('youtube_dlp_search',{query,limit,enabled:true});
    },
    update:()=>nativeCall('youtube_dlp_update')
  };
}

if(typeof document!=='undefined'){
  const musicSearch=createMusicSearch(localStorage,(command,args)=>native(command,args));
  const ytdlpToggle=document.getElementById('music-ytdlp-enabled');
  const ytdlpStatus=document.getElementById('music-ytdlp-status');
  const ytdlpUpdateButton=document.getElementById('music-ytdlp-update');
  if(ytdlpToggle){
    ytdlpToggle.checked=musicSearch.enabled();
    ytdlpToggle.addEventListener('change',()=>{
      musicSearch.saveEnabled(ytdlpToggle.checked);
      if(ytdlpStatus)ytdlpStatus.textContent=ytdlpToggle.checked
        ?'yt-dlp search is on. It accesses YouTube without official permission, can break when YouTube changes, and should be updated manually. Moon reads search metadata only; it does not download media.'
        :'yt-dlp search is off. Moon will use the YouTube results page and its local tile reader.';
    });
  }
  if(ytdlpUpdateButton){
    ytdlpUpdateButton.addEventListener('click',async()=>{
      if(!window.__TAURI__?.core?.invoke){if(ytdlpStatus)ytdlpStatus.textContent='The updater is available in the installed desktop app.';return;}
      ytdlpUpdateButton.disabled=true;
      if(ytdlpStatus)ytdlpStatus.textContent='Downloading and verifying the latest official yt-dlp release…';
      try{
        const result=await musicSearch.update();
        if(ytdlpStatus)ytdlpStatus.textContent=`Updated yt-dlp to ${result.version}. Its SHA-256 matched the official release checksum.`;
      }catch(error){if(ytdlpStatus)ytdlpStatus.textContent=String(error?.message||error);}
      finally{ytdlpUpdateButton.disabled=false;}
    });
  }
  window.sophiaMusicSearch=musicSearch;
}

if(typeof module!=='undefined'&&module.exports)module.exports={createMusicSearch,ytdlpPreferenceKey};
