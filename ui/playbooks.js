'use strict';
let playbookRegistry=[],playbookRegistryLoaded=false;
const playbooksReady=(async()=>{
  try{
    const names=await (await fetch('playbooks/manifest.json',{cache:'no-store'})).json();
    const loaded=await Promise.all(names.map(async name=>{
      if(!/^[a-z0-9-]+\.json$/i.test(name))throw Error('Invalid playbook manifest entry.');
      const book=await (await fetch('playbooks/'+name,{cache:'no-store'})).json();
      if(!book.id||!book.name||!Array.isArray(book.aliases)||!Array.isArray(book.steps)||!Array.isArray(book.verifiers))throw Error('Invalid playbook '+name);
      return book;
    }));
    playbookRegistry=loaded;
  }catch(error){console.warn('Playbook registry could not load:',error);playbookRegistry=[];}
  playbookRegistryLoaded=true;
  return playbookRegistry;
})();
if(typeof document!=='undefined')document.addEventListener('submit',event=>{
  if(event.target?.id!=='chat-form'||playbookRegistryLoaded)return;
  event.preventDefault();event.stopImmediatePropagation();
  void playbooksReady.then(()=>{if(byId('question')?.value.trim())byId('chat-form').requestSubmit();});
},true);
function matchedPlaybook(text){
  const value=String(text||'').toLowerCase();
  const action=/\b(open|go|visit|search|find|play|pause|resume|next|skip|join|enter|click|press|send|message|tell|watch|stream|scroll|close|switch|look|show)\b/i.test(value);
  if(!action)return null;
  const sorted=[...playbookRegistry].sort((a,b)=>Math.max(...b.aliases.map(s=>s.length))-Math.max(...a.aliases.map(s=>s.length)));
  for(const book of sorted){
    if(book.id==='browser')continue;
    if(book.aliases.some(alias=>new RegExp('(?:^|[^\\p{L}\\d])'+escapeRegExp(alias)+'(?:$|[^\\p{L}\\d])','iu').test(value)))return book;
    if(book.urls.some(url=>value.includes(url.toLowerCase())))return book;
    if(book.processes.some(process=>new RegExp('(?:^|[^\\p{L}\\d])'+escapeRegExp(process)+'(?:$|[^\\p{L}\\d])','iu').test(value)))return book;
  }
  if(/\b(?:browser|website|web page|tab|url)\b|https?:\/\//i.test(value))return playbookRegistry.find(b=>b.id==='browser')||null;
  return null;
}
function escapeRegExp(value){return String(value).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function playbookTarget(book){
  if(!book)return 'active';
  if(['netflix','youtube','disney-plus','prime-video','youtube-music'].includes(book.id))return (globalThis.moonBrowser?.name||'Opera GX');
  if(book.id==='spotify')return 'Spotify';if(book.id==='discord')return 'Discord';if(book.id==='roblox')return 'Roblox';
  return (globalThis.moonBrowser?.name||'Opera GX');
}
