'use strict';
const memoryMetaKey='sophia-memory-meta.v1',glossaryKey='sophia-glossary.v1',approvedKey='sophia-approved-playbooks.v1';
const portablePreferenceKeys=['assistant-display','island-movement','music-frame','sophia-provider','sophia-claude-model','sophia-model','sophia-theme','sophia-motion-level','agent-dry','agent-trusted','agent-browser','mic-keybind','chat-loop'];
const normMemory=s=>String(s||'').trim().toLocaleLowerCase();
function safeMemoryPayload(data){
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('The memory file is not a Sophia export.');
  const facts=Array.isArray(data.facts)?data.facts.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,500)).slice(0,300):[];
  const glossary=Array.isArray(data.glossary)?data.glossary.filter(x=>x&&typeof x.phrase==='string'&&typeof x.meaning==='string').map(x=>({phrase:x.phrase.trim().slice(0,100),meaning:x.meaning.trim().slice(0,140),app:String(x.app||'').trim().slice(0,60),kind:String(x.kind||'').slice(0,24),type:String(x.type||'').slice(0,24),url:/^https?:\/\//i.test(String(x.url||''))?String(x.url).slice(0,700):'',artists:String(x.artists||'').slice(0,160),badge:String(x.badge||'').slice(0,60),thumbnailWords:String(x.thumbnailWords||'').slice(0,220),source:String(x.source||'imported').slice(0,40),createdAt:Number(x.createdAt)||Date.now(),lastUsedAt:Number(x.lastUsedAt)||0})).filter(x=>x.phrase&&x.meaning).slice(0,400):[];
  const preferences={};
  for(const key of portablePreferenceKeys){const value=data.preferences?.[key];if(typeof value!=='string')continue;
    const allowed={'island-movement':['horizontal','free'],'music-frame':['manual','auto'],'sophia-provider':['device','claude','code'],'sophia-theme':['blue','violet','teal'],'sophia-motion-level':['full','reduced','off'],'agent-dry':['true','false']};
    if(allowed[key]&&!allowed[key].includes(value))continue;
    if(/\r|\n|[\u0000-\u001f]/.test(value))continue;
    if(key==='assistant-display'&&value.length>28)continue;
    preferences[key]=value.slice(0,240);
  }
  const playbooks=Array.isArray(data.approvedPlaybooks)?data.approvedPlaybooks.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string').slice(0,100):[];
  return {format:'sophia-memory-v1',exportedAt:String(data.exportedAt||new Date().toISOString()).slice(0,40),facts,glossary,preferences,approvedPlaybooks:playbooks};
}
function mergeMemoryPayload(current,incoming,replacements=[]){
  const next=structuredClone(safeMemoryPayload(current)),source=safeMemoryPayload(incoming),replace=new Set(replacements),conflicts=[];
  for(const fact of source.facts){const old=next.facts.find(v=>normMemory(v)===normMemory(fact));if(!old)next.facts.push(fact);}
  for(const entry of source.glossary){const key='glossary|'+normMemory(entry.app)+'|'+normMemory(entry.phrase),old=next.glossary.find(v=>normMemory(v.app)===normMemory(entry.app)&&normMemory(v.phrase)===normMemory(entry.phrase));
    if(!old)next.glossary.push(entry);else if(old.meaning!==entry.meaning){conflicts.push({key,label:(entry.app?entry.app+' · ':'')+entry.phrase,current:old.meaning,incoming:entry.meaning});if(replace.has(key))Object.assign(old,entry);}}
  for(const [key,value] of Object.entries(source.preferences)){const old=next.preferences[key];if(old===undefined)next.preferences[key]=value;else if(old!==value){const id='preferences|'+key;conflicts.push({key:id,label:key,current:old,incoming:value});if(replace.has(id))next.preferences[key]=value;}}
  const have=new Set(next.approvedPlaybooks.map(x=>x.id));for(const row of source.approvedPlaybooks)if(!have.has(row.id))next.approvedPlaybooks.push(row);
  return {data:next,conflicts,addedFacts:next.facts.length-safeMemoryPayload(current).facts.length,addedGlossary:source.glossary.filter(x=>!safeMemoryPayload(current).glossary.some(y=>normMemory(x.app)===normMemory(y.app)&&normMemory(x.phrase)===normMemory(y.phrase))).length};
}
function resolveMemoryAliases(text,entries){let out=String(text);for(const row of (entries||[]).filter(x=>!x.app&&x.phrase&&x.meaning).sort((a,b)=>b.phrase.length-a.phrase.length)){const escaped=row.phrase.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');out=out.replace(new RegExp('(^|[^\\p{L}\\d])('+escaped+')(?=$|[^\\p{L}\\d])','giu'),(_m,a)=>a+row.meaning);}return out;}
function upsertGlossaryAlias(rows,entry){
  const old=rows.find(x=>normMemory(x.app)===normMemory(entry.app)&&normMemory(x.phrase)===normMemory(entry.phrase));
  if(old){if(entry.kind!=='media-item'||old.kind!=='media-item')return false;Object.assign(old,entry,{source:entry.source||'Updated after correction',lastUsedAt:Date.now()});return true;}
  rows.push({...entry,source:entry.source||'Learned from correction',createdAt:Date.now(),lastUsedAt:Date.now()});return true;
}
async function encryptMemoryPayload(payload,password){
  if(!password||password.length<8)throw Error('Use an export password with at least 8 characters.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt']);
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(safeMemoryPayload(payload))));
  const enc=bytes=>btoa(String.fromCharCode(...bytes));
  return {format:'sophia-memory-encrypted-v1',kdf:'PBKDF2-SHA256',iterations:310000,cipher:'AES-256-GCM',salt:enc(salt),iv:enc(iv),data:enc(new Uint8Array(ciphertext))};
}
async function decryptMemoryPayload(envelope,password){
  if(envelope?.format!=='sophia-memory-encrypted-v1'||envelope.kdf!=='PBKDF2-SHA256'||envelope.cipher!=='AES-256-GCM'||envelope.iterations!==310000)throw Error('Unsupported or invalid encrypted memory file.');
  const dec=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0)),salt=dec(envelope.salt),iv=dec(envelope.iv);
  if(salt.length!==16||iv.length!==12||envelope.data.length>2_000_000)throw Error('Invalid encrypted memory file size.');
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,dec(envelope.data));return safeMemoryPayload(JSON.parse(new TextDecoder().decode(plain)));
}
if(typeof window!=='undefined')window.sophiaMemoryTools={safeMemoryPayload,mergeMemoryPayload,resolveMemoryAliases,upsertGlossaryAlias,encryptMemoryPayload,decryptMemoryPayload};

if(typeof document!=='undefined'){
  const $=id=>document.getElementById(id),dialog=$('memory-dialog'),content=$('memory-content'),search=$('memory-search'),status=$('memory-status');
  const tabs=[...document.querySelectorAll('[data-memory-tab]')];let active='glossary',pendingImport=null;
  const parseArray=key=>{try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[];}catch{return[];}};
  function meta(){try{return JSON.parse(localStorage.getItem(memoryMetaKey)||'{}')||{};}catch{return{};}}
  function writeMeta(value){localStorage.setItem(memoryMetaKey,JSON.stringify(value));}
  function facts(){return (localStorage.getItem('assistant-memory')||'').split('\n').map(s=>s.trim()).filter(Boolean).slice(0,300);}
  function glossary(){
    const rows=parseArray(glossaryKey);
    for(const line of (localStorage.getItem('streaming-glossary')||'').split('\n')){const m=/^([a-z-]+)\s*:\s*([^=]+?)\s*=\s*([^|\r\n]{1,50})$/i.exec(line.trim());if(m&&!rows.some(x=>normMemory(x.app)===normMemory(m[1])&&normMemory(x.phrase)===normMemory(m[2])))rows.push({app:m[1].toLowerCase(),phrase:m[2].trim(),meaning:m[3].trim(),source:'Existing setting',createdAt:0,lastUsedAt:0});}
    return rows;
  }
  function writeGlossary(rows){
    localStorage.setItem(glossaryKey,JSON.stringify(rows));
    const streaming=rows.filter(row=>row.kind!=='media-item'&&/^(netflix|youtube|youtube-music|spotify|disney-plus|prime-video)$/.test(row.app||'')).map(row=>`${row.app}: ${row.phrase} = ${row.meaning}`);
    localStorage.setItem('streaming-glossary',[...new Set(streaming)].join('\n'));
    const field=$('stream-glossary');if(field)field.value=localStorage.getItem('streaming-glossary')||'';
  }
  function recordMeta(kind,key,source='I added it'){
    const all=meta();all[kind]??={};const old=all[kind][key]||{};all[kind][key]={source:old.source||source,createdAt:old.createdAt||Date.now(),lastUsedAt:old.lastUsedAt||0};writeMeta(all);
  }
  function markFactUsed(value){const key=normMemory(value),all=meta();all.facts??={};if(all.facts[key]){all.facts[key].lastUsedAt=Date.now();writeMeta(all);}}
  function markAliasUsed(app,phrase){const key=normMemory(app)+'|'+normMemory(phrase),all=meta();all.glossary??={};if(all.glossary[key]){all.glossary[key].lastUsedAt=Date.now();writeMeta(all);}}
  function saveAlias(entry){const rows=glossary();if(!upsertGlossaryAlias(rows,entry))return false;writeGlossary(rows);recordMeta('glossary',normMemory(entry.app)+'|'+normMemory(entry.phrase),entry.source||'Learned from correction');return true;}
  function resolveText(text){return resolveMemoryAliases(text,glossary());}
  const routinesKey='sophie.routines.v1';
  const routines=()=>parseArray(routinesKey).filter(r=>typeof r?.name==='string'&&typeof r.body==='string');
  function writeFacts(rows){
    const value=rows.join('\n');
    localStorage.setItem('assistant-memory',value);
    if(typeof preference!=='undefined')preference.value=value;
  }
  function discordNames(label){
    const rows=glossary().filter(x=>normMemory(x.app)==='discord'&&normMemory(x.phrase)===normMemory(label));
    return rows.map(x=>x.meaning).filter(v=>typeof v==='string'&&/^@?[\p{L}\d_. -]{1,48}$/u.test(v));
  }
  // Store the user's wording only. Rebuild and validate every step again on launch.
  function routineParts(body){
    return body.split(/\s*(?:[,;]\s*(?:and then |then |and )?|\s+(?:and then|then|and)\s+(?=(?:open|launch|set|start|add|resume|play|calculate)s? ))\s*/i)
      .map(part=>part.trim().replace(/^(open|launch|set|start|add|resume|play|calculate)s /i,'$1 ')
        .replace(/^((?:start|set) (?:a )?(?:timer for )?\d+)\s*(m|s|h)\b/i,(_,n,u)=>n+' '+({m:'minutes',s:'seconds',h:'hours'})[u.toLowerCase()]));
  }
  function routineSteps(body){
    if(!body.trim()||/[\r\n]/.test(body))throw Error('Add at least one step.');
    const parts=routineParts(body);
    if(parts.length>8||body.length>600)throw Error('Use up to eight short steps.');
    return parts.map(part=>{
      const step=notepadCompanionStep(part.replace(/(\d)-minute timer$/i,'$1 minute timer'));
      if(step&&['timer','note','frame','open','navigate','calculate'].includes(step.op))return step;
      if(/^(?:resume|play) (?:my )?music$/i.test(part))return plannedStep('media','resume');
      const open=/^(?:open|launch) (.{1,140})$/i.exec(part);
      if(open&&/^(?:[\p{L}\d][\p{L}\d .+_-]*|[A-Za-z]:\\[^<>:"|?*\r\n]+)$/u.test(open[1]))
        return plannedStep('open',open[1]);
      throw Error('Unsupported routine step “'+part+'”. Try open Blender, resume music, set a 25 minute timer.');
    });
  }
  let proposal=null,recentFact=null;
  function clearProposal(){proposal=null;recentFact=null;}
  function personalRequest(words){
    const old=proposal,prior=recentFact;clearProposal();
    const text=words.trim().replace(/[.!?]+$/,'');
    const reply=message=>({kind:'memory',goal:words,remembered:{reply:message}});
    const offer=(description,save,key=null)=>{
      proposal={save,key,at:Date.now(),prompt:description+'\nSay “yes” to confirm or “cancel” to leave it unchanged.'};
      return reply(proposal.prompt);
    };
    if(old&&Date.now()-old.at<90000&&dialogue.messages.at(-1)?.content===old.prompt){
      if(/^(?:save it|yes|yes please|remember that)$/i.test(text))return reply(old.save());
      if(/^(?:no|cancel|no thanks)$/i.test(text))return reply('Nothing saved.');
    }
    const previous=old||prior;
    const correction=/^(?:no[, ]+|actually[, ]+)?i (?:meant|mean) (.{1,120})$/i.exec(text);
    if(correction&&previous?.key&&Date.now()-previous.at<90000&&dialogue.messages.at(-1)?.content===previous.prompt)
      return personalRequest('Remember that my '+previous.key+' is '+correction[1]);
    const alias=/^(?:(?:actually|no)[, ]+)?when i say (.{1,40}?),? i mean (@?[\p{L}\d_. -]{1,48}) on discord$/iu.exec(text);
    if(alias){
      const phrase=alias[1].trim(),meaning=alias[2].trim();
      const names=discordNames(phrase);
      return offer('On Discord, use “'+meaning+'” for “'+phrase+'”'+(names.length?' instead of “'+names.join(' / ')+'”':'')+'?',()=>{
        const rows=glossary().filter(x=>normMemory(x.app)!=='discord'||normMemory(x.phrase)!==normMemory(phrase));
        writeGlossary([...rows,{app:'discord',phrase,meaning,source:'Confirmed correction',createdAt:Date.now()}]);
        return 'Saved in the Discord glossary. I’ll show the recipient before sending.';
      });
    }
    const style=/^(?:(?:actually|no)[, ]+)?(?:remember (?:that )?)?i prefer (short|brief|concise|detailed|long|step[ -]by[ -]step) (?:answers|replies|responses)$/i.exec(text);
    const fact=style?[text,'response style',style[1]+' answers']:/^(?:(?:actually|no)[, ]+)?(?:remember (?:that )?)?my ([\p{L} ]{1,40}?) is (?:now )?(.{1,120})$/iu.exec(text);
    if(fact&&!/^(?:remember |actually\b|no[, ])/i.test(text)&&
       !/^(?:name|nickname|(?:current )?project|preferred .+|favou?rite .+|response style|project folder)$/i.test(fact[1]))return null;
    const lookup=/^(?:what(?: is|['’]s)|forget) my ([\p{L} ]{1,40})$/iu.exec(text);
    if(fact||lookup){
      const key=(fact||lookup)[1].trim(),prefix='My '+key+' is ';
      const matches=facts().filter(x=>normMemory(x).startsWith(prefix.toLowerCase()));
      if(lookup&&!matches.length)return null;
      if(fact&&!matches.length&&/^(?:actually|no)\b/i.test(text)&&!/^(?:name|nickname|(?:current )?project|preferred .+|favou?rite .+|response style|project folder)$/i.test(key))return null;
      if(lookup&&!/^forget /i.test(text)){
        recentFact={key,at:Date.now(),prompt:matches.join('\n')};
        return reply(recentFact.prompt);
      }
      if(fact&&/\b(?:password|secret|pin|token|key|passcode)\b/i.test(key))return reply('Please keep credentials out of personal memory.');
      const next=fact?prefix+fact[2]:'';
      if(next&&matches.includes(next))return reply('Already saved. '+next);
      return offer((matches.length?'Currently saved: '+matches.join(', ')+'\n':'')+(next||'Forget this fact?'),()=>{
        const rows=facts().filter(x=>!matches.includes(x));
        if(next)rows.push(next);
        if(next&&rows.join('\n').length>2000)return 'Memory is full. Edit saved facts in Memory Center.';
        writeFacts(rows);
        if(next)recordMeta('facts',normMemory(next),'Confirmed in chat');
        if(next)recentFact={key,at:Date.now(),prompt:'Saved. '+next};
        return next?recentFact.prompt:'Forgot that fact.';
      },next?key:null);
    }
    const create=/^(?:create|save|update|change|replace|make) (?:a |my |the )?routine (?:called |named )?([\p{L}\d _-]{1,40}?)(?:\s*[:,]\s*| that | to )(.+)$/iu.exec(text);
    const command=/^(run|start|show|preview|delete|forget) (?:my |the )?routine (.+)$/i.exec(text)||
      /^(run|start|show|preview|delete|forget) (?:my |the )?(.+?) routine$/i.exec(text);
    const shortcut=/^let['’]s (.+)$/i.exec(text);
    const append=/^add (.+) to (?:my |the )?(.+?) routine$/i.exec(text);
    const change=/^(remove|replace|change) step (\d+) (?:in|of|from) (?:my |the )?(.+?) routine(?: (?:with|to) (.+))?$/i.exec(text);
    if(/^(?:show|list) (?:my )?routines$/i.test(text))return reply(routines().map(r=>r.name+' — '+r.body).join('\n')||'Try “Create routine work: open Blender, set a 25 minute timer”.');
    if(!create&&!command&&!shortcut&&!append&&!change)return null;
    const name=(create?.[1]||change?.[3]||append?.[2]||command?.[2]||shortcut[1]).trim();
    const others=()=>routines().filter(r=>normMemory(r.name)!==normMemory(name));
    const saved=routines().find(r=>normMemory(r.name)===normMemory(name));
    if(!create&&!saved)return shortcut?null:reply('No routine named “'+name+'”. Say “list my routines”.');
    const action=command?.[1].toLowerCase();
    const describe=parts=>parts.map((step,i)=>(i+1)+'. '+step).join('\n');
    if(action==='show'||action==='preview')return reply(saved.name+'\n'+describe(routineParts(saved.body)));
    if(action==='delete'||action==='forget')return offer('Remove routine “'+name+'”?',()=>{
      localStorage.setItem(routinesKey,JSON.stringify(others()));return 'Removed routine '+name+'.';
    });
    const parts=routineParts(create?create[2]:saved.body);
    if(append)parts.push(...routineParts(append[1]));
    if(change){
      const i=Number(change[2])-1,remove=change[1].toLowerCase()==='remove';
      if(i<0||i>=parts.length)return reply('Choose a step from 1 to '+parts.length+'.');
      if(remove&&parts.length===1)return reply('That is the only step. Say “delete routine '+name+'” to remove it.');
      if(remove===!!change[4])return reply('Try “Replace step 1 in my '+name+' routine with open Blender”.');
      parts.splice(i,1,...(remove?[]:routineParts(change[4])));
    }
    const editing=create||append||change;
    if(editing)for(const [i,part] of parts.entries()){
      if(!/^open my project folder$/i.test(part))continue;
      const paths=facts().filter(f=>/^my project folder is [a-z]:\\/i.test(f));
      if(paths.length!==1)return reply('First tell me “My project folder is C:\\Projects\\Example” with your actual folder.');
      parts[i]='open '+paths[0].replace(/^my project folder is /i,'');
    }
    const body=parts.join(', ');
    const steps=routineSteps(body);
    if(!editing)return {kind:'workflow',goal:body,steps};
    return offer((saved?'Update':'Create')+' routine “'+name+'”?\n'+describe(parts),()=>{
      localStorage.setItem(routinesKey,JSON.stringify([...others(),{name,body}]));
      return 'Saved. Say “Run routine '+name+'” or “Let’s '+name+'”.';
    });
  }
  window.sophiaMemory={markFactUsed,markAliasUsed,saveAlias,resolveText,discordNames,personalRequest,clearProposal};
  function dateLabel(value){return value?new Date(value).toLocaleString():'Not used yet';}
  function itemRow(label,value,metaText,saveFn,removeFn){
    const row=document.createElement('article');row.className='memory-row';row.dataset.search=(label+' '+value+' '+metaText).toLowerCase();
    const input=document.createElement('input');input.value=value;input.setAttribute('aria-label','Edit '+label);
    const metaLine=document.createElement('small');metaLine.textContent=metaText;const actions=document.createElement('div');actions.className='memory-row-actions';
    const save=document.createElement('button');save.type='button';save.textContent='Save';save.onclick=()=>{try{saveFn(input.value);status.textContent='Saved locally. You can undo it by editing or deleting this item.';render();}catch(e){status.textContent=String(e.message||e);}};
    const remove=document.createElement('button');remove.type='button';remove.textContent='Forget this';remove.onclick=()=>{removeFn();status.textContent='Forgotten from local memory.';render();};actions.append(save,remove);row.append(makeReportDisclosure(label,[input,metaLine,actions]));return row;
  }
  function renderGlossary(){
    content.replaceChildren();const rows=glossary(),filter=normMemory(search.value);const top=document.createElement('div');top.className='memory-add';
    const phrase=document.createElement('input'),meaning=document.createElement('input'),app=document.createElement('input'),add=document.createElement('button');phrase.placeholder='Phrase (for example: Moon account)';meaning.placeholder='Meaning (for example: Moon)';app.placeholder='App scope (optional)';add.textContent='Add alias';
    add.onclick=()=>{const p=phrase.value.trim(),m=meaning.value.trim(),a=app.value.trim().toLowerCase();if(!p||!m){status.textContent='Enter both an alias and its meaning.';return;}if(rows.some(x=>normMemory(x.app)===normMemory(a)&&normMemory(x.phrase)===normMemory(p))){status.textContent='That alias already exists for this app.';return;}rows.push({app:a,phrase:p,meaning:m,source:'I added it',createdAt:Date.now(),lastUsedAt:0});writeGlossary(rows);recordMeta('glossary',normMemory(a)+'|'+normMemory(p));phrase.value=meaning.value=app.value='';status.textContent=`Saved “${p}” as ${m}.`;render();};top.append(phrase,meaning,app,add);content.append(top);
    for(const entry of rows){const key=normMemory(entry.app)+'|'+normMemory(entry.phrase),m=meta().glossary?.[key]||entry;const label=(entry.app?entry.app+' · ':'')+entry.phrase;
      if(filter&&!normMemory(label+' '+entry.meaning+' '+(m.source||'')).includes(filter))continue;
      const row=document.createElement('article');row.className='memory-row';row.dataset.search=(label+' '+entry.meaning).toLowerCase();
      const fields=document.createElement('div');fields.className='memory-add memory-edit';const alias=document.createElement('input'),value=document.createElement('input'),scope=document.createElement('input');alias.value=entry.phrase;value.value=entry.meaning;scope.value=entry.app;alias.setAttribute('aria-label','Alias phrase');value.setAttribute('aria-label','Alias meaning');scope.setAttribute('aria-label','Alias app scope');fields.append(alias,value,scope);
      const evidence=[entry.type,entry.artists,entry.badge,entry.thumbnailWords].filter(Boolean).join(' · ');
      const detail=document.createElement('small');detail.textContent=`${entry.kind==='media-item'?'Media match · ':''}${evidence?evidence+' · ':''}${m.source||entry.source||'Existing setting'} · created ${dateLabel(m.createdAt||entry.createdAt)} · last used ${dateLabel(m.lastUsedAt||entry.lastUsedAt)}${entry.url?' · '+entry.url:''}`;
      const actions=document.createElement('div');actions.className='memory-row-actions';const save=document.createElement('button');save.textContent='Save';save.onclick=()=>{const next={...entry,phrase:alias.value.trim(),meaning:value.value.trim(),app:scope.value.trim().toLowerCase()};if(!next.phrase||!next.meaning){status.textContent='Phrase and meaning cannot be empty.';return;}Object.assign(entry,next);entry.source='Edited by me';entry.lastUsedAt=entry.lastUsedAt||0;writeGlossary(rows);recordMeta('glossary',key,'Edited by me');status.textContent='Glossary entry saved locally.';render();};const remove=document.createElement('button');remove.textContent='Forget this';remove.onclick=()=>{writeGlossary(rows.filter(x=>x!==entry));status.textContent='Alias removed.';render();};actions.append(save,remove);row.append(makeReportDisclosure(label+' → '+entry.meaning,[fields,detail,actions]));content.append(row);
    }
  }
  function renderFacts(){
    content.replaceChildren();const list=facts(),filter=normMemory(search.value),info=meta();const add=document.createElement('div');add.className='memory-add';const input=document.createElement('input'),button=document.createElement('button');input.placeholder='A fact you want Sophia to remember';button.textContent='Add fact';button.onclick=()=>{const value=input.value.trim();if(!value)return;if(list.some(x=>normMemory(x)===normMemory(value))){status.textContent='That fact is already saved.';return;}list.push(value);writeFacts(list);recordMeta('facts',normMemory(value));input.value='';status.textContent='Saved locally: '+value;render();};add.append(input,button);content.append(add);
    for(const routine of routines()){
      if(filter&&!normMemory(routine.name+' '+routine.body).includes(filter))continue;
      const rest=()=>routines().filter(r=>normMemory(r.name)!==normMemory(routine.name));
      content.append(itemRow('Routine · '+routine.name,routine.body,'Say “Run routine '+routine.name+'”',value=>{
        const body=value.trim();routineSteps(body);
        localStorage.setItem(routinesKey,JSON.stringify([...rest(),{name:routine.name,body}]));
      },()=>localStorage.setItem(routinesKey,JSON.stringify(rest()))));
    }
    for(const fact of list){if(filter&&!normMemory(fact).includes(filter))continue;const key=normMemory(fact),m=info.facts?.[key]||{};content.append(itemRow(fact,fact,`${m.source||'Existing memory'} · created ${dateLabel(m.createdAt)} · last used ${dateLabel(m.lastUsedAt)}`,next=>{if(!next.trim())throw Error('Fact cannot be empty.');const i=list.indexOf(fact);list[i]=next.trim();writeFacts(list);recordMeta('facts',normMemory(next),'Edited by me');},()=>{writeFacts(list.filter(x=>x!==fact));}));}
  }
  function renderPreferences(){
    content.replaceChildren();const names={'assistant-display':'Assistant name','island-movement':'Movement','music-frame':'Music frame','sophia-provider':'Chat provider','sophia-claude-model':'Claude model ID','sophia-model':'Local model','sophia-theme':'Accent theme','sophia-motion-level':'Animation level','agent-dry':'Desktop dry run','agent-trusted':'Trusted app names'};const filter=normMemory(search.value);
    for(const key of portablePreferenceKeys){const label=names[key],value=localStorage.getItem(key);if(value==null||filter&&!normMemory(key+' '+label+' '+value).includes(filter))continue;
      const row=document.createElement('article');row.className='memory-row';const input=document.createElement('input');input.value=value;input.setAttribute('aria-label',label);const metaLine=document.createElement('small');metaLine.textContent='Saved in this app profile · local preference';const actions=document.createElement('div');actions.className='memory-row-actions';const save=document.createElement('button');save.textContent='Save';save.onclick=()=>{if(['sophia-theme'].includes(key)&&!['blue','violet','teal'].includes(input.value))return status.textContent='Choose blue, violet or teal.';if(key==='sophia-motion-level'&&!['full','reduced','off'].includes(input.value))return status.textContent='Choose Full, Reduced or Off.';localStorage.setItem(key,input.value);window.dispatchEvent(new CustomEvent('sophia-preferences-changed',{detail:{key,value:input.value}}));status.textContent=label+' saved locally.';render();};const remove=document.createElement('button');remove.textContent='Reset';remove.onclick=()=>{localStorage.removeItem(key);window.dispatchEvent(new CustomEvent('sophia-preferences-changed',{detail:{key,value:null}}));render();};actions.append(save,remove);row.append(makeReportDisclosure(label+' · '+value,[input,metaLine,actions]));content.append(row);
    }
  }
  function renderWorking(){
    content.replaceChildren();const filter=normMemory(search.value),current=working||{};const rows=[];
    if(current.goal)rows.push(['Current goal',current.goal,()=>{working.goal='';working.plan=null;storeWorking();render();}]);
    for(const [i,action] of (current.actions||[]).entries())rows.push(['Recent action '+(i+1),Array.isArray(action)?action.join(' · '):String(action),()=>{working.actions.splice(i,1);storeWorking();render();}]);
    for(const [i,item] of (current.entities||[]).entries())rows.push([item.kind||'Entity',item.name,()=>{working.entities.splice(i,1);storeWorking();render();}]);
    if(current.plan)rows.push(['Task plan',`${current.plan.goal||''} · step ${(current.plan.next||0)+1} of ${(current.plan.steps||[]).length}`,()=>{working.plan=null;storeWorking();render();}]);
    rows.push(['Idle expiry','Working context expires after about 10 minutes without activity',()=>{clearWorking();status.textContent='Working state cleared.';render();}]);
    for(const [label,value,forget] of rows){if(filter&&!normMemory(label+' '+value).includes(filter))continue;const row=document.createElement('article');row.className='memory-row';const title=document.createElement('strong'),text=document.createElement('p'),remove=document.createElement('button');title.textContent=label;text.textContent=String(value).slice(0,500);remove.textContent='Forget this';remove.onclick=forget;row.append(title,text,remove);content.append(row);}
  }
  function renderConversation(){
    content.replaceChildren();const filter=normMemory(search.value),tools=window.sophiaConversationMemory;
    const note=document.createElement('p');note.className='memory-note';note.textContent='Recent conversation context is stored on this PC and may be included with relevant requests. Review, edit, or forget any item here.';content.append(note);
    const clear=document.createElement('button');clear.type='button';clear.textContent='Clear conversation history';clear.onclick=()=>{if(!confirm('Clear all saved conversation messages and summaries?'))return;tools?.clear();status.textContent='Conversation history cleared from local memory.';render();};content.append(clear);
    const memory=tools?.snapshot?.()||{messages:[],older:[],summary:[]};let shown=0;
    function addRow(section,index,label,value){
      if(filter&&!normMemory(label+' '+value).includes(filter))return;
      const row=document.createElement('article');row.className='memory-row';row.dataset.search=normMemory(label+' '+value);
      const heading=document.createElement('strong'),editor=document.createElement('textarea'),actions=document.createElement('div'),save=document.createElement('button'),forget=document.createElement('button');
      heading.textContent=label;editor.value=value;editor.rows=Math.min(5,Math.max(2,Math.ceil(value.length/72)));editor.setAttribute('aria-label','Edit '+label);save.type=forget.type='button';save.textContent='Save';forget.textContent='Forget this';actions.className='memory-row-actions';
      save.onclick=()=>{if(!tools?.edit?.(section,index,editor.value)){status.textContent='Enter some text before saving.';return;}status.textContent='Conversation item edited locally.';render();};
      forget.onclick=()=>{tools?.forget?.(section,index);status.textContent='Conversation item forgotten.';render();};actions.append(save,forget);row.append(heading,editor,actions);content.append(row);shown++;
    }
    for(let i=memory.summary.length-1;i>=0;i--)addRow('summary',i,'Summary '+(i+1),String(memory.summary[i]||''));
    for(let i=memory.older.length-1;i>=0;i--){const item=memory.older[i];addRow('older',i,'Older · '+(item.role==='assistant'?'Sophie':'You'),String(item.content||''));}
    for(let i=memory.messages.length-1;i>=0;i--){const item=memory.messages[i];addRow('messages',i,'Recent · '+(item.role==='assistant'?'Sophie':'You'),String(item.content||''));}
    if(!shown){const empty=document.createElement('p');empty.textContent='No saved conversation items match this search.';content.append(empty);}
  }
  function render(){if(!dialog?.open)return;for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.memoryTab===active));({glossary:renderGlossary,facts:renderFacts,preferences:renderPreferences,conversation:renderConversation,working:renderWorking}[active]||renderGlossary)();}
  tabs.forEach(tab=>tab.onclick=()=>{active=tab.dataset.memoryTab;render();});search.oninput=render;
  $('manage-memory').onclick=()=>{active='glossary';dialog.showModal();render();animateFrame(dialog);followAnimation();};$('memory-close').onclick=$('memory-done').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{$('memory-import-preview').hidden=true;pendingImport=null;followAnimation();});
  function collect(){const preferences={};for(const key of portablePreferenceKeys){const v=localStorage.getItem(key);if(v!==null)preferences[key]=v;}return safeMemoryPayload({exportedAt:new Date().toISOString(),facts:facts(),glossary:glossary(),preferences,approvedPlaybooks:parseArray(approvedKey)});}
  function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);}
  $('memory-export').onclick=async()=>{try{const payload=collect();if(confirm('Export your local facts, glossary and preferences as an encrypted file? Choose Cancel to create a plain JSON export after a personal-data warning.')){const password=prompt('Set an export password (at least 8 characters). It is never saved.');if(password===null)return;download('sophia-memory-encrypted.sophia-memory',await encryptMemoryPayload(payload,password));}else{if(!confirm('This unencrypted export contains personal facts and app aliases. Continue?'))return;download('sophia-memory.json',payload);}status.textContent='Memory export created on this PC.';}catch(e){status.textContent=String(e.message||e);}};
  $('memory-import').onclick=()=>$('memory-import-file').click();
  $('memory-import-file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>2_000_000)throw Error('Choose a memory file under 2 MB.');let value=JSON.parse(await file.text());if(value.format==='sophia-memory-encrypted-v1'){const password=prompt('Enter the export password.');if(password===null)return;value=await decryptMemoryPayload(value,password);}pendingImport=safeMemoryPayload(value);showImportPreview();}catch(err){status.textContent=String(err.message||err);}finally{e.target.value='';}};
  function showImportPreview(){const current=collect(),merged=mergeMemoryPayload(current,pendingImport),panel=$('memory-import-preview'),conflicts=$('memory-conflicts');conflicts.replaceChildren();panel.hidden=false;$('memory-import-summary').textContent=`${merged.addedFacts} new facts, ${merged.addedGlossary} new aliases, ${Object.keys(pendingImport.preferences).length} preference fields, and ${pendingImport.approvedPlaybooks.length} approved-playbook records. Conflicts are skipped unless you select Replace.`;
    for(const item of merged.conflicts){const label=document.createElement('label'),check=document.createElement('input'),text=document.createElement('span');check.type='checkbox';check.dataset.replace=item.key;text.textContent=`${item.label}: current “${item.current}” · import “${item.incoming}”`;label.append(check,text);conflicts.append(label);}
  }
  $('memory-import-cancel').onclick=()=>{$('memory-import-preview').hidden=true;pendingImport=null;};
  $('memory-import-apply').onclick=()=>{if(!pendingImport)return;try{const current=collect(),keys=[...$('memory-conflicts').querySelectorAll('[data-replace]:checked')].map(el=>el.dataset.replace),merged=mergeMemoryPayload(current,pendingImport,keys).data;localStorage.setItem('assistant-memory',merged.facts.join('\n'));writeGlossary(merged.glossary);for(const [key,value] of Object.entries(merged.preferences))localStorage.setItem(key,value);localStorage.setItem(approvedKey,JSON.stringify(merged.approvedPlaybooks));$('memory-import-preview').hidden=true;pendingImport=null;window.dispatchEvent(new CustomEvent('sophia-preferences-changed'));status.textContent='Selected memory was merged locally. API keys and passwords were not imported.';render();}catch(e){status.textContent=String(e.message||e);}};
  $('memory-forget-all').onclick=()=>{if(!confirm('Forget all saved routines, facts, app aliases, conversation history and working task context? This will not remove API keys or app settings.'))return;proposal=null;localStorage.removeItem(routinesKey);writeFacts([]);localStorage.removeItem('assistant-memory');localStorage.removeItem(streamingPlaybookStorageKey());localStorage.removeItem(glossaryKey);localStorage.removeItem(memoryMetaKey);localStorage.removeItem('sophie.session.v1');localStorage.removeItem('sophia-music-query-cache.v1');localStorage.removeItem(approvedKey);window.sophiaConversationMemory?.clear();clearWorking();status.textContent='Saved facts, aliases, conversation and working context were forgotten.';render();};
  function streamingPlaybookStorageKey(){return 'streaming-glossary';}
}
