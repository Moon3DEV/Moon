'use strict';
// Find the right lyrics for what a player calls a song. Video titles hold the artist, the song
// and a lot of noise, and the "artist" is often just the channel.
const lyricsMatch=(()=>{
  const noise=/\b(?:official|officiel(?:le)?|lyrics?|paroles|letra|(?:music |lyric )?video|audio|clip|visuali[sz]er|m\/?v|h[dq]|uhd|[248]k|\d{3,4}p|\d{2,3}\s?fps|remaster(?:ed)?|explicit|clean|color coded|full song|sub(?:bed|s|titles?|titulado)|single version|album version|original mix|prod(?:uced)?\b.*)/i;
  // These are different recordings: the words may fit, the timing does not.
  const versions=[['live',/\blive\b|\ben (?:vivo|direct)\b|\bunplugged\b/i],['remix',/\bremix\b|\bmashup\b|\bbootleg\b|\bextended\b/i],['acoustic',/\bacoustic\b|\bacoustique\b|\bpiano version\b/i],['fast',/\bsped[ -]?up\b|\bspeed up\b|\bnightcore\b/i],['slow',/\bslowed\b|\breverb\b/i],['cover',/\bcover\b/i],['instrumental',/\binstrumental\b|\bkaraoke\b/i],['edit',/\bradio edit\b/i],['demo',/\bdemo\b/i]];
  const squash=text=>String(text||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,'');
  const featuring=/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i;
  const tidy=text=>text.replace(/\s+/g,' ').replace(/^[\s\-–—|,:]+|[\s\-–—|,:]+$/g,'');

  function channel(name){
    return tidy(String(name||'').replace(/\s+-\s+topic$/i,'').replace(/\s*vevo$/i,'').replace(/\s+official(?:\s+(?:artist\s+)?channel)?$/i,''));
  }
  function sameArtist(a,b){
    const names=text=>[text,...String(text||'').split(/\s*(?:,|;|\/|&|\bx\b|\band\b|\bfeat\.?|\bft\.?|\bfeaturing\b)\s*/i)].map(squash).filter(n=>n.length>1);
    const left=names(a),right=names(b);
    return left.some(n=>right.includes(n));
  }
  // Every reasonable way to read a title, best first.
  function read(title,artist){
    const found=new Set();
    const label=text=>{
      const kinds=versions.filter(([,test])=>test.test(text)).map(([kind])=>kind);
      kinds.forEach(kind=>found.add(kind));
      return kinds.length>0||noise.test(text)||/^(?:feat\.?|ft\.?|featuring|with)\s/i.test(text);
    };
    let text=String(title||'').slice(0,300);
    text=text.replace(/[([【「『]([^()[\]【】「」『』]*)[)\]】」』]/g,(whole,inner)=>label(inner)?' ':whole);
    const bars=text.split(/\s+[|｜]\s+/);text=bars[0];bars.slice(1).forEach(label);
    let pieces=text.split(/\s+[-–—]\s+/).map(tidy).filter(Boolean);
    const by=channel(artist);
    // "Artist - Live" can be a song called Live, so the last piece after the artist always stays.
    while(pieces.length>1&&!(pieces.length===2&&sameArtist(pieces[0],by))&&label(pieces.at(-1)))pieces.pop();
    const last=pieces.length-1;
    if(last>=0)pieces[last]=tidy(pieces[last].replace(featuring,'').replace(/(?:\s+(?:official\s+(?:(?:music|lyric)\s+)?(?:video|audio)|(?:music|lyrics?)\s+video|with lyrics|lyrics|paroles|h[dq]|4k))+$/i,''))||pieces[last];
    const readings=[];
    const add=(song,who)=>{
      song=tidy(song||'');who=tidy((who||'').replace(featuring,''));
      if(song&&who&&!readings.some(r=>squash(r.title)===squash(song)&&squash(r.artist)===squash(who)))readings.push({title:song,artist:who});
    };
    const quoted=pieces.length===1&&/^(.+?)\s+["“](.+?)["”]$/.exec(pieces[0]);
    if(quoted)add(quoted[2],quoted[1]);
    if(pieces.length>1){
      const first=pieces[0],rest=pieces.slice(1).join(' - '),end=pieces.at(-1),start=pieces.slice(0,-1).join(' - ');
      if(sameArtist(first,by))add(rest,first);
      else if(sameArtist(end,by))add(start,end);
      else{add(rest,first);add(pieces.join(' - '),by);add(start,end);}
    }else add(pieces[0],by);
    return {readings,versions:[...found].sort().join()};
  }
  // The best record whose song and artist both match, and whether its timing can be trusted.
  function choose(records,title,artist,duration){
    const wanted=read(title,artist);let best=null;
    for(const record of Array.isArray(records)?records:[]){
      if(!record||!(record.syncedLyrics||record.plainLyrics||record.instrumental))continue;
      const entry=read(record.trackName,record.artistName);
      if(!wanted.readings.some(w=>entry.readings.some(e=>squash(w.title)===squash(e.title)&&squash(w.title)&&(sameArtist(w.artist,e.artist)||sameArtist(w.artist,record.artistName)))))continue;
      const same=entry.versions===wanted.versions,gap=duration>0&&record.duration>0?Math.abs(record.duration-duration):Infinity;
      // A video can have a short intro, and then the timing buttons fix the difference.
      const timed=!!record.syncedLyrics&&same&&gap<=12;
      const score=(timed?60:0)+(gap<=2?30:0)+(same?20:0)+(record.syncedLyrics?5:0)-Math.min(gap,60)-((record.instrumental||/instrumental/.test(entry.versions))&&!/instrumental/.test(wanted.versions)?40:0);
      if(!best||score>best.score)best={record,timed,score};
    }
    return best&&{record:best.record,timed:best.timed};
  }
  return {read,choose};
})();
if(typeof window!=='undefined')window.lyricsMatch=lyricsMatch;
(() => {
  const panel=document.querySelector('#p-music .track,#remote');
  const button=document.createElement('button'),box=document.createElement('aside');
  button.type='button';
  button.disabled=true;
  button.className='lyrics-toggle';
  button.textContent='Lyrics';
  button.title='Look up song title, artist and duration on LRCLIB while enabled';
  button.setAttribute('aria-pressed','false');
  button.setAttribute('aria-expanded','false');
  button.setAttribute('aria-controls','music-lyrics');
  if(panel.id==='remote')panel.querySelector('header').insertBefore(button,panel.querySelector('#dismiss'));
  else panel.append(button);
  box.hidden=true;
  box.className='lyrics';
  box.id='music-lyrics';
  box.innerHTML='<div></div><small>LRCLIB<span class="lyrics-timing" hidden><button type="button" title="Show the lyrics half a second earlier" aria-label="Lyrics earlier">−</button><output></output><button type="button" title="Show the lyrics half a second later" aria-label="Lyrics later">+</button></span></small>';
  panel.append(box);
  const timing=box.querySelector('.lyrics-timing'),offsetText=timing.querySelector('output');
  const lines=box.firstChild,mini=document.createElement('span'),miniText=document.createElement('span');
  mini.id='mini-track';
  miniText.className='lyric-text';
  document.querySelector('#clock')?.before(mini);
  const pill=mini.closest?.('#pill');
  let miniHasCue=false;
  // On a side or in a corner the island keeps its size, so a long line or title gets smaller text instead.
  const fitMini=()=>{
    if(!mini.style)return;
    mini.style.removeProperty('font-size');
    if(!miniText.textContent||pill?.dataset?.mode!=='idle'||!document.body?.matches?.('[data-island-side],[data-island-corner]'))return;
    for(let size=14;size>=9;size--){
      mini.style.setProperty('font-size',size+'px','important');
      if(mini.scrollWidth<=mini.clientWidth+1&&mini.scrollHeight<=mini.clientHeight+1)break;
    }
  };
  const measureMini=()=>{
    fitMini();
    if(!miniHasCue||pill?.dataset?.mode==='open'){
      pill?.style?.removeProperty?.('--cue-height');return;
    }
    const rect=miniText.getBoundingClientRect?.();
    const height=Math.ceil(rect?.height||miniText.scrollHeight||0);
    if(height>0)pill?.style?.setProperty?.('--cue-height',Math.max(62,height+28)+'px');
  };
  const miniResizeObserver=typeof window.ResizeObserver==='function'?new window.ResizeObserver(measureMini):null;
  miniResizeObserver?.observe(mini);
  if(!miniResizeObserver&&typeof window.addEventListener==='function')window.addEventListener('resize',measureMini);
  const scheduleMiniMeasure=()=>typeof window.requestAnimationFrame==='function'?window.requestAnimationFrame(measureMini):measureMini();
  if(pill&&typeof window.MutationObserver==='function')new window.MutationObserver(scheduleMiniMeasure).observe(pill,{attributes:true,attributeFilter:['data-mode']});
  const cover=new Image(),small=new Image();
  cover.alt=small.alt='';
  cover.hidden=small.hidden=true;
  panel.querySelector('.record').append(cover);
  mini.before(small);
  let current,stamp,key,request,cues=[],index=-2;
  let offset=0;
  const cache=new Map(),offsetKey='moon-lyrics-timing';
  // Timing is remembered for each song and length, for the last 60 songs that were changed.
  function savedOffsets(){
    try{const rows=JSON.parse(localStorage.getItem(offsetKey)||'[]');return Array.isArray(rows)?rows.filter(row=>Array.isArray(row)&&typeof row[0]==='string'&&Number.isFinite(row[1])):[];}
    catch{return [];}
  }
  function showOffset(){
    timing.hidden=!cues.length;
    offsetText.textContent=(offset>0?'+':'')+offset.toFixed(1)+' s';
  }
  function shift(by){
    offset=Math.max(-30,Math.min(30,offset+by));
    const rows=savedOffsets().filter(row=>row[0]!==key);
    if(offset)rows.push([key,offset]);
    localStorage.setItem(offsetKey,JSON.stringify(rows.slice(-60)));
    index=-2;showOffset();tick();
  }
  const [earlier,later]=timing.querySelectorAll('button');
  earlier.onclick=()=>shift(-.5);
  later.onclick=()=>shift(.5);
  function tick(){
    if(!current)return;
    const time=playbackPosition(current,stamp)-offset;
    const i=cues.findLastIndex(c=>c.time<=time);
    if(i!==index&&cues.length){
      const visible=panel.id==='remote'?[i<0?0:i]:[i-1,i,i+1];
      lines.replaceChildren(...visible.map(n=>{
        const el=document.createElement(n===i?'strong':'span');
        el.textContent=cues[n]?.text||'';
        return el;
      }));
      if(lines.scrollHeight>lines.clientHeight){
        const line=lines.querySelector('strong');
        if(line)lines.scrollTop=Math.max(0,line.offsetTop-lines.firstChild.offsetTop-(lines.clientHeight-line.offsetHeight)/2);
      }
      index=i;
    }
    const cue=current.playing&&cues[i]?.text;
    const cueChanged=miniHasCue!==!!cue;
    miniHasCue=!!cue;
    mini.toggleAttribute('data-cue',miniHasCue);
    // Keep the original metadata for lookup and the expanded player.
    const title=(current.title||'').replace(/\s*[[(](?:official\s+)?(?:lyrics?|lyric video|music video|audio|video)[\])]\s*$/i,'');
    const label=current.playing?(cue||title):'';
    if(miniText.textContent!==label){
      miniText.textContent=label;mini.title=label;
      mini.replaceChildren();if(label)mini.append(miniText);
      scheduleMiniMeasure();
    }else if(cueChanged)scheduleMiniMeasure();
  }
  async function lookup(){
    request?.abort();
    cues=[];index=-2;offset=savedOffsets().find(row=>row[0]===key)?.[1]||0;
    showOffset();
    tick();
    lines.textContent='Waiting for song details';
    if(box.hidden||!current?.title||!current.artist)return;
    const {title,artist}=current,duration=Math.round(current.duration)||0;
    const controller=request=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),15000);
    lines.textContent='Finding lyrics…';
    try{
      const ask=async(path,params)=>{
        // The free service sometimes fails for a moment, so try each request twice.
        for(let attempt=0;;attempt++){
          const res=await fetch('https://lrclib.net/api/'+path+'?'+new URLSearchParams(params),{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
          if(res.ok)return res.json();
          if(res.status===404)return null;
          if(attempt)throw Error('LRCLIB '+res.status);
          await new Promise(next=>setTimeout(next,900));
          if(controller.signal.aborted)throw Error('Cancelled');
        }
      };
      const stale=()=>controller!==request||controller.signal.aborted;
      let found=cache.get(key);
      if(!found){
        const records=[],look=()=>lyricsMatch.choose(records,title,artist,duration);
        const {readings}=lyricsMatch.read(title,artist);
        for(const reading of readings.slice(0,3)){
          records.push(...(await ask('search',{track_name:reading.title,artist_name:reading.artist})||[]));
          if(stale())return;
          if(look()?.timed)break;
        }
        // A wider search also finds songs saved under a slightly different artist.
        if(!look()&&readings.length){
          records.push(...(await ask('search',{q:readings[0].title+' '+readings[0].artist})||[]));
          if(stale())return;
        }
        found=look()||{record:{},timed:false};
        if(cache.size>=12)cache.delete(cache.keys().next().value);
        cache.set(key,found);
      }
      if(stale())return;
      const data=found.record;
      if(found.timed)for(const row of data.syncedLyrics.split('\n')){
        const text=row.replace(/^(\[\d+:\d+(?:\.\d+)?\])+/,'').trim();
        for(const m of row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g))cues.push({time:Number(m[1])*60+Number(m[2]),text});
      }
      cues.sort((a,b)=>a.time-b.time);
      lines.textContent=data.instrumental?'Instrumental':data.plainLyrics||(data.syncedLyrics||'').replace(/^(?:\[[^\]]*\])+\s?/gm,'')||'Lyrics unavailable';
      lines.scrollTop=0;
      showOffset();
      tick();
    }catch{
      // Not saved, so turning Lyrics off and on tries again.
      if(request===controller)lines.textContent='The lyrics service did not answer. Turn Lyrics off and on to try again.';
    }finally{clearTimeout(timeout);}
  }
  button.onclick=()=>{
    const show=box.hidden;
    box.hidden=!show;
    button.textContent=show?'Hide lyrics':'Lyrics';
    button.title=show?'Hide lyrics':'Look up song title, artist and duration on LRCLIB';
    button.setAttribute('aria-pressed',String(show));
    button.setAttribute('aria-expanded',String(show));
    panel.toggleAttribute('data-lyrics',show);
    button.disabled=box.hidden&&(!current?.title||!current.artist);
    lookup();
  };
  window.musicView=(track,timestamp)=>{
    if(track?.cover?.startsWith('data:image/jpeg;base64,')){
      if(cover.src!==track.cover)cover.src=small.src=track.cover;
      cover.hidden=small.hidden=false;
    }else cover.hidden=small.hidden=true;
    current=track;stamp=timestamp;
    button.disabled=box.hidden&&(!track?.title||!track.artist);
    if(!track){
      miniHasCue=false;
      miniText.textContent=mini.title=mini.textContent='';
      mini.removeAttribute('data-cue');
      scheduleMiniMeasure();
    }
    const next=JSON.stringify([track?.title,track?.artist,Math.round(track?.duration)]);
    if(key!==next){key=next;lookup();}
    else tick();
  };
  setInterval(()=>{if(current?.playing&&cues.length&&!document.hidden)tick();},200);
})();
