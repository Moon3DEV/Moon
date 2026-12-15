'use strict';
(() => {
  const panel=document.querySelector('#p-music .track,#remote');
  const button=document.createElement('button'),box=document.createElement('aside');
  button.type='button';
  button.disabled=true;
  button.className='lyrics-toggle';
  button.textContent='Lyrics';
  button.title='Look up song title, artist and duration on LRCLIB while enabled';
  button.setAttribute('aria-pressed','false');
  panel.querySelector('.track-head').append(button);
  box.hidden=true;
  box.className='lyrics';
  box.innerHTML='<div></div><small>LRCLIB</small>';
  panel.append(box);
  const lines=box.firstChild,mini=document.createElement('span');
  mini.id='mini-track';
  document.querySelector('#clock')?.before(mini);
  const cover=new Image(),small=new Image();
  cover.alt=small.alt='';
  cover.hidden=small.hidden=true;
  panel.querySelector('.record').append(cover);
  mini.before(small);
  let current,stamp,key,request,cues=[],index=-2;
  const cache=new Map();
  function tick(){
    if(!current)return;
    const time=playbackPosition(current,stamp);
    const i=cues.findLastIndex(c=>c.time<=time);
    if(i!==index&&cues.length){
      lines.replaceChildren(...[i-1,i,i+1].map(n=>{
        const el=document.createElement(n===i?'strong':'span');
        el.textContent=cues[n]?.text||'';
        return el;
      }));
      index=i;
    }
    const cue=current.playing&&cues[i]?.text;
    mini.toggleAttribute('data-cue',!!cue);
    // Keep the original metadata for lookup and the expanded player.
    const title=(current.title||'').replace(/\s*[[(](?:official\s+)?(?:lyrics?|lyric video|music video|audio|video)[\])]\s*$/i,'');
    const label=current.playing?(cue||title):'';
    if(mini.textContent!==label)mini.textContent=label;
  }
  async function lookup(){
    request?.abort();
    cues=[];index=-2;
    mini.textContent='';
    tick();
    lines.textContent='Waiting for song details';
    if(box.hidden||!current?.title||!current.artist)return;
    const duration=Math.round(current.duration);
    const params=new URLSearchParams({track_name:current.title,artist_name:current.artist});
    if(duration>0&&duration<=3600)params.set('duration',duration);
    const controller=request=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),8000);
    lines.textContent='Finding lyrics…';
    try{
      let data=cache.get(key);
      if(!data){
        const res=await fetch('https://lrclib.net/api/get?'+params,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
        if(!res.ok&&res.status!==404)throw Error();
        data=res.ok?await res.json():{};
        if(controller!==request||controller.signal.aborted)return;
        if(cache.size>=12)cache.delete(cache.keys().next().value);
        cache.set(key,data);
      }
      if(duration>0&&Math.abs(data.duration-duration)>2)data={};
      if(duration>0)for(const row of (data.syncedLyrics||'').split('\n')){
        const text=row.replace(/^(\[\d+:\d+(?:\.\d+)?\])+/,'').trim();
        for(const m of row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g))cues.push({time:Number(m[1])*60+Number(m[2]),text});
      }
      cues.sort((a,b)=>a.time-b.time);
      lines.textContent=data.instrumental?'Instrumental':data.plainLyrics||'Lyrics unavailable';
      lines.scrollTop=0;
      tick();
    }catch{
      if(request===controller)lines.textContent='Lyrics unavailable';
    }finally{clearTimeout(timeout);}
  }
  button.onclick=()=>{
    box.hidden=!box.hidden;
    button.setAttribute('aria-pressed',String(!box.hidden));
    panel.toggleAttribute('data-lyrics',!box.hidden);
    lookup();
  };
  window.musicView=(track,timestamp)=>{
    if(track?.cover?.startsWith('data:image/jpeg;base64,')){
      if(cover.src!==track.cover)cover.src=small.src=track.cover;
      cover.hidden=small.hidden=false;
    }else cover.hidden=small.hidden=true;
    current=track;stamp=timestamp;
    button.disabled=!track?.title||!track.artist;
    if(!track){
      mini.textContent='';
      mini.removeAttribute('data-cue');
    }
    const next=JSON.stringify([track?.title,track?.artist,Math.round(track?.duration)]);
    if(key!==next){key=next;lookup();}
    else tick();
  };
  setInterval(()=>{if(current?.playing&&cues.length&&!document.hidden)tick();},200);
})();
