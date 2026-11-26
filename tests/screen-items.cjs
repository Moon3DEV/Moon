const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const context=vm.createContext({requestBody:s=>s.replace(/^(?:can you |please )/i,'').replace(/[?.!]$/,''),console,URL,setTimeout});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../ui/screen-items.js'),'utf8'),context);
const report=[];
function media(name,type,pos,help=''){return {key:name,name,role:'Hyperlink',help,automation:type,box:[20+pos%2*270,100+Math.floor(pos/2)*135,244,96]};}
function fixture(app,rows,options={}){
 const memory=new Map(),working={},id=report.length+1,record={id,app,turns:[],observations:[],selections:[],actions:[],replies:[]};report.push(record);
 const state={title:'Home · '+app,rows,stamp:1,playing:false,track:'',choices:[],imageCalls:0,subject:null};
 context.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 Object.assign(context,{working,readMemory:(k,f)=>memory.has(k)?JSON.parse(memory.get(k)):f,short:(s,n)=>String(s||'').slice(0,n),rankFacts:()=>options.facts||[],
   saveStep(){},storeWorking(){},recordAction(){},entity(){},showControlState(){},turn(){},agentDry:{checked:false},agentQuestion:async()=>true,claudeModel:{value:'offline'},
   window:{__TAURI__:{core:{Channel:class{}}}},modelCall:(args,invoke)=>invoke('chat',args),agentPermission:async()=>true});
 const window='window:22:'+id;
 const button=(name,n)=>({key:name,name,role:'Button',help:'',automation:'transport',box:[20+n*80,420,65,30]});
 const playback=(name)=>{state.playing=true;state.title=name+' · '+app;state.track=name;state.stamp++;state.rows=[button('Pause',0),button('Next',1),button('Mute',2)];};
 const tool=async(op,p={})=>{
   if(op==='item-list'){const cached=p.stamp===String(state.stamp);
     const result={window,title:state.title,url:app==='Spotify'?'https://open.spotify.com/':'https://www.youtube.com/',width:560,height:500,stamp:String(state.stamp),cached,
       rows:cached?null:state.rows,playback:{title:state.track,playing:state.playing,muted:options.muted??false}};
     return result;
   }
   if(op==='observe'){state.imageCalls++;return {image:'synthetic-thumbnail-scene',title:state.title};}
   if(op==='item-search'){assert.equal(p.query,options.query);state.rows=options.results;state.stamp++;record.actions.push(['search',p.query]);return;}
   if(op==='item-activate'){
     const hit=state.rows.find(r=>r.key===p.key&&r.name===p.name);assert(hit,'Must rebind to a currently visible named item');
     record.actions.push([p.method,p.name]);
     if(options.noChange)return;
     if(hit.name==='Pause'){state.playing=false;state.rows[0]=button('Play',0);state.stamp++;return;}
     if(hit.name==='Next')return playback('Next track '+(state.stamp+1));
     if(hit.name==='Play')return playback(state.track);
     return playback(hit.name.replace(/ by .+$/,''));
   }
   throw Error('Unexpected tool '+op);
 };
 async function ask(command,args){
   assert.equal(command,'chat');const data=JSON.parse(args.messages[0].content.split('Untrusted data: ')[1]);
   if(args.itemStage==='inventory'){assert(args.snapshot);return {annotations:options.annotations||[],extra:[]};}
   assert(!args.snapshot);record.observations.push(data.items);
   const best=data.scores[0];
   const choice={id:options.invalid?999:best?.score>=.54?best.id:null,confidence:.96,reason:best?'Visible matching cues and requested position':'No matching tile'};
   record.selections.push(choice);return choice;
 }
 return {state,record,async say(phrase){
   record.turns.push(phrase);const request=context.itemIntent(phrase);assert(request,phrase);
   const io=context.screenResolverIO({app,goal:phrase},{window,title:state.title},tool,ask,()=>{});io.delay=async()=>{};
   const trace=io.trace;const decisions=[];
   io.trace=(items,decision,ranks)=>{decisions.push({items,proposedId:decision.id,confidence:decision.confidence,reason:decision.reason});trace(items,decision,ranks);};
   const start=record.actions.length;
   const reply=await context.resolveScreenItem(request,io);record.replies.push(reply);
   const activated=record.actions.slice(start).filter(a=>a[0]!=='search').at(-1);
   const selected=decisions.at(-1)?.items.find(i=>i.title===activated?.[1]||i.title+' by '+(i.artist||i.channel)===activated?.[1]);
   (record.results??=[]).push({request:phrase,decisions,chosenId:selected?.id??null,result:reply});
   return reply;
 }};
}
(async()=>{
 const fairy=media('Fairy Lofi Playlist','playlist',1,'Dreamland · Playlist'),winter=media('Winter piano','video',0,'03:14');
 const f=fixture('YouTube',[winter,fairy]);assert.match(await f.say('play that fairy playlist'),/^Playing “Fairy Lofi Playlist”/);assert.equal(f.record.selections[0].id,2);assert.equal(f.state.imageCalls,0);
 const a=fixture('YouTube',[fairy,media('Fairy Tale Songs','playlist',0,'Playlist')]);assert.match(await a.say('play that fairy playlist'),/Which one/);assert.equal(a.record.actions.length,0);
 const b=fixture('YouTube',[media('Coastal Light','video',0),media('Quiet Garden','video',1)]);assert.match(await b.say('play the second video'),/Playing “Quiet Garden”/);
 const cat=fixture('YouTube',[media('Coastal Light','video',0),media('Quiet Garden','video',1)],{annotations:[{id:1,description:'A white cat on a red blanket'},{id:2,description:'Plants in a green courtyard'}]});assert.match(await cat.say('play the one with the cat'),/Playing “Coastal Light”/);assert.equal(cat.state.imageCalls,1);
 const edit={role:'Edit',key:'search',name:'Search',automation:'searchbox',box:[20,8,240,36]};
 const search=fixture('YouTube',[edit,winter],{query:'fairy playlist',results:[edit,fairy]});assert.match(await search.say('play that fairy playlist'),/Playing “Fairy Lofi Playlist”/);assert.equal(search.record.actions[0][0],'search');
 const t=fixture('YouTube',[fairy]);await t.say('play that fairy playlist');assert.match(await t.say('pause it'),/^Paused/);assert.match(await t.say('next one'),/^Playing “Next track/);assert.match(await t.say('skip to the next video'),/^Playing “Next track/);
 const s=fixture('Spotify',[media('Fairy Stories','playlist',0),media('Road trip','playlist',1)]);assert.match(await s.say('play Fairy Stories on Spotify'),/Playing “Fairy Stories”/);
 const song=fixture('Spotify',[media('Silver Rain by Maya','song',0),media('Night Train by Cleo','song',1)]);assert.match(await song.say('play the song Silver Rain by Maya on Spotify'),/Playing “Silver Rain”/);assert.equal(song.record.observations[0][0].artist,'Maya');
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 const bad=fixture('YouTube',[fairy],{invalid:true});await assert.rejects(bad.say('play that fairy playlist'),/outside the visible list/);assert.equal(bad.record.actions.length,0);
 const fail=fixture('YouTube',[fairy],{noChange:true});assert.match(await fail.say('play that fairy playlist'),/couldn’t verify/);assert.deepEqual(fail.record.actions.map(a=>a[0]),['invoke','click']);
 const remembered=fixture('YouTube',[edit,winter],{query:'Enchanted Fairy Lofi',results:[edit,media('Enchanted Fairy Lofi','playlist',0)],facts:['My fairy playlist is Enchanted Fairy Lofi']});
 assert.match(await remembered.say('play the fairy playlist I played yesterday'),/Playing “Enchanted Fairy Lofi”/);
 const muted=fixture('Spotify',[fairy],{muted:true});assert.match(await muted.say('play that fairy playlist'),/Audio is muted/);
 console.log('Verified YouTube, Spotify, clarification, layout, thumbnail, search, follow-ups, mute, invalid ID and failed verification.');
})().catch(e=>{console.error(e);process.exitCode=1});

