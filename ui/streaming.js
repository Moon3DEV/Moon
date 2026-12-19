'use strict';
const streamGlossary=byId('stream-glossary');
const streamStore='streaming-glossary';
function streamAliases(){
  const entries={};
  for(const line of (localStorage.getItem(streamStore)||'').split('\n')){
    const m=/^([a-z-]+)\s*:\s*([^=]+?)\s*=\s*([^|\r\n]{1,50})$/i.exec(line.trim());
    if(m&&streamingPlaybooks.some(book=>book.id===m[1].toLowerCase())){
      (entries[m[1].toLowerCase()]??=new Map()).set(m[2].toLowerCase().trim(),m[3].trim());
    }
  }
  try{for(const row of JSON.parse(localStorage.getItem('sophia-glossary.v1')||'[]'))if(row?.kind!=='media-item'&&row?.app&&row?.phrase&&row?.meaning&&(streamingPlaybooks.some(book=>book.id===row.app))){(entries[row.app]??=new Map()).set(row.phrase.toLowerCase().trim(),row.meaning.trim());}}catch{}
  return entries;
}
streamGlossary.value=localStorage.getItem(streamStore)||'';
streamGlossary.oninput=()=>localStorage.setItem(streamStore,streamGlossary.value);
function saveStreamAlias(book,phrase,profile){
  if(!phrase||/^my (?:account|profile)$/i.test(phrase)||streamAliases()[book.id]?.has(phrase.toLowerCase()))return;
  const lines=streamGlossary.value.trim().split('\n').filter(Boolean);
  lines.push(book.id+': '+phrase+' = '+profile);
  streamGlossary.value=lines.join('\n');streamGlossary.oninput();
}
function parseStreamingTask(text,books=streamingPlaybooks,aliases=streamAliases()){
  text=text.replace(/^(?:hey[, ]+)?(?:(?:can|could|would) you )?/i,'');
  const start=/^(?:(?:open|launch|visit|go (?:on|to)|start)\s+)?([\p{L}\d]+)\b\s*[, ]*/iu.exec(text);
  const book=books.find(entry=>entry.id===start?.[1].toLowerCase());
  if(!book)return null;
  const tail=text.slice(start[0].length).replace(/^for me\b[, ]*/i,'');
  const play=/\b(?:play|resume|continue|put on)\s+(?:(?:my|the)\s+)?(what (?:i|he|she) was watching|continue watching|(?:last|latest|recent|most recent)\s+(?:series?|show|episode|thing)(?:\s+(?:i|he|she)\s+(?:watched|was watching))?)$/i.exec(tail);
  if(!play)return null;
  const clause=tail.slice(0,play.index).replace(/(?:\b(?:and|then)\b)?[,\s]*$/i,'').trim();
  let phrase=clause.replace(/^(?:(?:and|then)[, ]+)?(?:go (?:on|to)|open|select|switch to|use|on|in|as)\s+/i,'').trim();
  if(phrase&&!/\b(?:account|profile)\b/i.test(phrase))return null;
  const saved=aliases[book.id];
  const explicit=phrase.replace(/^(?:the |my )/i,'').replace(/^(?:account|profile)\s+/i,'').replace(/\s+(?:account|profile)$/i,'').trim();
  const isDefault=/^my (?:account|profile)$/i.test(phrase);
  const profile=saved?.get(isDefault?'my account':phrase.toLowerCase())||(isDefault?'':explicit);
  if(profile.length>50||/[|=\r\n]/.test(profile+phrase))return null;
  const series=/\b(?:series?|episode)\b/i.test(play[1]);
  return {app:book.id,profile,phrase,target:'recent',series,needsProfile:isDefault&&!profile};
}
function streamReply(text){
  const task=working.streaming;
  if(!task)return null;
  if(task.state==='login'||task.state==='interrupted')return /^(?:continue|resume|go on)$/i.test(text)?{resume:true}:null;
  if(task.state==='profile'){
    const wanted=text.replace(/^(?:use|select|choose)\s+/i,'').replace(/\s+(?:profile|account)$/i,'');
    const selected=task.profiles?.find(name=>name.toLowerCase()===wanted.toLowerCase())||
      (task.needsProfile&&/^[\p{L}\d][\p{L}\d _'-]{0,49}$/u.test(wanted)?wanted:null);
    if(selected)return {profile:selected};
  }
  if(task.state==='movie')return /^(?:yes|yes please|play it|okay|go ahead)$/i.test(text)?{choice:task.choice}:null;
  if(task.state==='choice'){
    const named=task.candidates?.find(item=>item.title.toLowerCase()===text.toLowerCase());
    const index=/^[12]$/.test(text)?Number(text)-1:-1;
    const candidate=named||task.candidates?.[index];
    if(candidate)return {choice:candidate.path};
  }
  return null;
}
async function runStreaming(task,response,invoke=native){
  const book=streamingPlaybooks.find(record=>record.id===task.app);
  if(!book)return;
  const id=++sequence;
  busy(true);
  try{
    if(response?.profile){task.profile=response.profile;task.needsProfile=false;}
    if(task.needsProfile){task.state='profile';working.streaming=task;storeWorking();turn('assistant','Which '+book.name+' profile should I use?');return;}
    if(task.profile&&task.phrase&&!streamAliases()[book.id]?.has(task.phrase.toLowerCase().trim())){
      working.aliasOffer={app:book.id,phrase:task.phrase,meaning:task.profile,createdAt:Date.now()};
    }
    working.streaming=task;storeWorking();
    launchTarget='Open '+book.name+(task.profile?' as '+task.profile:'')+' and continue your most recent title';
    if(!await consent('Open apps')||id!==sequence)return;
    statusText(book.name+' · '+book.phases.join(' → '));
    const action=response?.choice?'choose':(response?.resume||response?.profile&&task.profiles?.length)?'resume':'start';
    const title=task.candidates?.find(item=>item.path===response?.choice)?.title||'';
    const value=await invoke('launch',{operation:book.resumeOperation,
      target:[task.profile,browserField.value,action,response?.choice||'',task.series?'series':'any',title.replace(/[|\r\n]/g,' ').slice(0,200)].join('|'),confirmed:true});
    if(id!==sequence)return;
    const report=typeof value==='string'?JSON.parse(value):value;
    if(Array.isArray(report.trace)&&typeof saveStep==='function'){
      activeHistoryTask='streaming-'+id;
      for(const entry of report.trace){const observation=entry.observation||{};saveStep('Netflix · '+(entry.action||entry.phase||'step'),entry.verification||'', '',null,{method:entry.method||'browser',browser:observation.browser||'',executable:observation.executable||'',profile:observation.profile||'',port:observation.port||0,versionCheck:observation.versionCheck||null,url:observation.url||'',title:observation.title||'',video:observation.video||observation,verified:/verified|selected from|dispatched inside/i.test(entry.verification||'')});}
    }
    task.state=report.state;task.phase=report.phase;task.candidates=report.candidates;task.choice=report.choice;task.profiles=report.profiles;working.streaming=task;
    if(report.state==='done')delete working.streaming;
    storeWorking();
    turn('assistant',report.message+(working.aliasOffer?` Save “${working.aliasOffer.phrase}” as ${book.name} profile “${working.aliasOffer.meaning}”?`:''));
  }catch(error){
    if(id===sequence){
      const reason=String(error.message||error);
      task.state='fallback';task.fallback=reason;delete working.streaming;storeWorking();
      if(typeof saveStep==='function')saveStep('Router fallback','Streaming playbook adapter failed: '+reason+' · continuing with the general browser agent.','',null,{method:'router',verified:false,fallback:'general-agent'});
      turn('assistant','The streaming playbook could not complete its first step. I’m continuing the same request with the browser agent.');
      const goal=task.goal||originalTask;
      if(goal){originalTask=goal;await runJob([plannedStep('interact',(globalThis.moonBrowser?.name||'Opera GX'))]);}
      else turn('assistant','I could not recover the original request. Please repeat it once.');
    }
  }finally{
    if(id===sequence){busy(false);statusText(providerName());}
  }
}
