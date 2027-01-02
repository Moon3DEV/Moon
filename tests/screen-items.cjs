'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const context=vm.createContext({requestBody:s=>s.replace(/^(?:can you |please )/i,'').replace(/[?.!]$/,''),console,URL,setTimeout,Date,Map,Set});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../ui/chatgpt.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../ui/screen-items.js'),'utf8'),context);
const report=[];
function media(name,type,pos,help='',extra={}){const box=[20+pos%3*270,100+Math.floor(pos/3)*145,244,118];return {key:'node-'+pos,name,role:'Hyperlink',help,automation:type,box,thumbnailBox:[box[0],box[1],box[2],86],...extra};}
function fixture(app,rows,options={}){
 const memory=new Map(),working={},id=report.length+1,record={id,app,turns:[],observations:[],selections:[],actions:[],replies:[],ocr:[],vision:[],searches:[],scrolls:[],traces:[],ytdlpCalls:0,longConfirmations:[],notes:[]};report.push(record);
 const state={title:options.title||'Home · '+app,rows,stamp:1,playing:false,track:'',imageCalls:0,subject:null,url:options.url||(app==='Spotify'?'https://open.spotify.com/':'https://www.youtube.com/')};
 const initialPage={url:state.url,title:state.title,rows:[...rows]};
 const button=(name,n)=>({key:name,name,role:'Button',help:'',automation:'transport',box:[20+n*80,420,65,30]});
 const playback=(name,item)=>{state.playing=true;state.title=name+' · '+app;state.track=name;state.stamp++;state.rows=options.blocker?[{...button(options.blocker,0),role:'Text'}]:[button('Pause',0),button('Next',1),button('Mute',2)];
   let list='',video='fixture-video';try{const u=new URL(item?.link||'');list=u.searchParams.get('list')||'';video=u.searchParams.get('v')||video;}catch{}state.url='https://www.youtube.com/watch?v='+encodeURIComponent(video)+(list?'&list='+encodeURIComponent(list):'');};
 const setPage=(url)=>{
   state.url=url;state.stamp++;
   if(url===initialPage.url){state.rows=[...initialPage.rows];state.title=initialPage.title;return;}
   let stage='plain-search';try{const u=new URL(url);if(u.pathname==='/feed/playlists')stage='library-playlists';else if(u.pathname==='/feed/history')stage='library-history';else if(u.searchParams.get('list')==='LL')stage='library-liked';else if(u.searchParams.get('list')==='WL')stage='library-watch-later';else if(u.searchParams.has('sp'))stage='playlist-search';}catch{}
   const route=options.pages?.[stage];state.rows=route||[];state.title=(stage.includes('search')?'Search · ':'YouTube · ')+stage;
 };
 context.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const memoryApi={markAliasUsed(){},saveAlias(entry){const rows=JSON.parse(memory.get('sophia-glossary.v1')||'[]');const old=rows.find(x=>x.app===entry.app&&x.phrase===entry.phrase);if(old)Object.assign(old,entry);else rows.push(entry);memory.set('sophia-glossary.v1',JSON.stringify(rows));return true;}};
 Object.assign(context,{working,readMemory:(k,f)=>memory.has(k)?JSON.parse(memory.get(k)):f,short:(s,n)=>String(s||'').slice(0,n),rankFacts:()=>options.facts||[],
   saveStep(label,detail){record.notes.push([label,detail]);},storeWorking(){},recordAction(){},entity(){},showControlState(){},turn(){},agentDry:{checked:false},isClaude:()=>true,provider:{value:'claude'},claudeModel:{value:'offline'},
   window:{sophiaMemory:memoryApi,__TAURI__:{core:{Channel:class{}}}},modelCall:(args,invoke)=>invoke('chat',args),agentPermission:async()=>true,sameVisualTarget:async()=>true});
 if(options.glossary)memory.set('sophia-glossary.v1',JSON.stringify(options.glossary));
 const boundWindow='window:22:'+id;
 const pagePath=()=>new URL(state.url).pathname;
 const visualItems=()=>options.visualPages?.[pagePath()]||options.visualItems||[];
 const shotData=()=>options.ocrPages?.[pagePath()]||options.ocrPage||{};
 const viewport=()=>({width:shotData().width||options.width||920,height:shotData().height||options.height||620});
 const pageRegion=()=>shotData().pageBox||options.pageBox||[0,0,viewport().width,viewport().height];
 const tool=async(op,p={})=>{
   if(op==='item-list'){
     if(p.watchProbe)return {watchProbe:true,window:boundWindow,title:state.title,url:state.url,playback:{title:state.track,playing:state.playing,position:record.samples||1,muted:false}};
     const cached=String(p.stamp||'')===String(state.stamp);
     const current=options.currentMedia||{};
     if(p.progressOnly){
       record.probes=(record.probes||0)+1;
       return {window:boundWindow,title:state.title,url:options.probeUrl||state.url,progressOnly:true,
         playback:{position:options.frozen?1:++record.samples,title:state.track,playing:state.playing,muted:false}};
     }
     record.fullReads=(record.fullReads||0)+1;
     if(record.fullReads===2&&options.lateRows){state.rows=options.lateRows;state.stamp++;}
     return {window:boundWindow,title:state.title,url:state.url,...viewport(),stamp:String(state.stamp),cached,pageBox:pageRegion(),
       rows:cached?null:state.rows,accessibility:options.accessibility||'available',playback:{position:options.frozen?1:record.samples=(record.samples||0)+1,title:state.track||current.title||'',artist:current.artist||'',playing:state.playing||!!current.playing,muted:options.muted??false}};
   }
   if(op==='item-ocr'){
     const tiles=JSON.parse(p.tiles||'[]');record.ocr.push({language:p.language,images:p.images,ids:tiles.map(t=>t.id),tiles:tiles.map(t=>({id:t.id,title:t.label,box:t.box}))});
     return {language:p.language,localOcr:options.localOcr!==false,reason:options.ocrReason||'',results:tiles.map(t=>{const text=options.ocr?.[t.id]||options.ocrByTitle?.[t.label]||'';return {id:t.id,text,confidence:text ? .6 : 0,image:p.images?('tile-crop-'+t.id):null};})};
   }
   if(op==='observe'){
     state.imageCalls++;if(options.observeFailure)throw Error(options.observeFailure);
     return {image:options.noImage?null:'synthetic-screen',title:state.title,window:boundWindow,...viewport(),pageBox:pageRegion(),
       pageLines:p.skipOcr?null:shotData().pageLines||null};
   }
   if(op==='navigate'){record.searches.push(p.url);setPage(p.url);if(options.playOnNavigate){let u;try{u=new URL(p.url);}catch{}if(u?.pathname==='/watch')playback(options.playOnNavigate.title||u.searchParams.get('v'),options.playOnNavigate);}return {opened:true};}
   if(op==='scroll'){record.scrolls.push(p.ticks);const page=options.scrollPages?.shift();if(page){state.rows=page;state.stamp++;}return {scrolled:true};}
   if(op==='item-search'){record.actions.push(['search',p.query]);state.rows=options.searchResults||[];state.stamp++;return;}
   if(op==='click'){
     const [left,top,w,h]=pageRegion(),{width,height}=viewport();
     const px=p.x*width/1000,py=p.y*height/1000;
     const contains=([x,y,w,h])=>px>=x&&px<=x+w&&py>=y&&py<=y+h;
     const hit=visualItems().find(item=>Array.isArray(item.box)&&contains([left+item.box[0]*w/1000,top+item.box[1]*h/1000,item.box[2]*w/1000,item.box[3]*h/1000]))||
       shotData().pageLines?.filter(row=>contains(row.box)).map(row=>({title:row.text.replace(/\s+I\s+/g,' | ')}))[0];
     assert(hit,'Visual action must land inside an observed media tile');record.actions.push(['click-point',hit.title]);
     playback(hit.title,hit);return {clicked:true};
   }
   if(op==='item-activate'){
     const hit=state.rows.find(r=>r.key===p.key&&r.name===p.name);assert(hit,'Must bind to a currently visible named item');
     record.actions.push([p.method,p.name]);if(options.noChange)return;
     if(hit.name==='Pause'){state.playing=false;state.rows[0]=button('Play',0);state.stamp++;return;}
     if(hit.name==='Next')return playback('Next track '+(state.stamp+1));
     if(hit.name==='Play')return playback(state.track);
     const item=(context.buildItems(state.rows,app)||[]).find(i=>i.key===hit.key);
     return playback(hit.name.replace(/ by .+$/,''),item||hit);
   }
   throw Error('Unexpected tool '+op);
 };
 async function ask(command,args){
   assert.equal(command,'chat');const content=args.messages[0].content,block=content.split('SCREEN_DATA_UNTRUSTED_BEGIN\n')[1]?.split('\nSCREEN_DATA_UNTRUSTED_END')[0];assert(block,'media item evidence must be explicitly delimited as untrusted');const data=JSON.parse(block);
   if(args.itemStage==='tile'){record.vision.push(data);return options.tileVision?.[data.id]||{};}
   if(args.itemStage==='inventory'){assert(args.snapshot,'Visual inventory must receive the bound-window screenshot');record.inventory??=[];record.inventory.push(data);return {items:visualItems()};}
   assert.equal(args.itemStage,'choose');assert(!args.snapshot,'Candidate choice should use compact item data, not a screen image');record.observations.push(data.items);
   const best=data.scores[0],choice={id:options.invalid?999:best?.score>=.54?best.id:null,confidence:.96,reason:best?'Highest grounded tile score':'No clear visible match'};
   record.selections.push(choice);return choice;
 }
 return {state,record,working,memory,async say(phrase){
   record.turns.push(phrase);const request=context.itemIntent(phrase);assert(request,phrase);
   if(request.pick&&working.screenChoice){request.selected=working.screenChoice;request.pick=working.screenChoice.title;working.screenChoice=null;working.visualChoice=null;}
   const io=context.screenResolverIO({app,goal:phrase,browser:options.browser===true},{window:boundWindow,title:state.title,url:state.url},tool,ask,()=>{}, {
     youtubeSearchEnabled:()=>!!options.ytdlpEnabled,
     youtubeSearch:async(query,limit)=>{record.ytdlpCalls++;if(options.ytDlpError)throw Error('fixture search unavailable');return {items:options.ytDlp||[],version:'fixture'};},
     confirmLongMusic:async(item,duration)=>{record.longConfirmations.push({title:item.title,duration});return typeof options.confirmLongMusic==='function'?options.confirmLongMusic(item,duration):options.confirmLongMusic!==false;}
   });io.delay=async ms=>{record.waited=(record.waited||0)+ms;};
   const trace=io.trace;io.trace=(items,decision,ranks,context)=>{record.traces.push({items,decision,ranks,context});trace(items,decision,ranks,context);};
   const start=record.actions.length,reply=await context.resolveScreenItem(request,io);record.replies.push(reply);
   const activated=record.actions.slice(start).filter(a=>!['navigate','search'].includes(a[0])).at(-1);
   (record.results??=[]).push({request:phrase,chosenAction:activated||null,result:reply});return reply;
 }};
}
(async()=>{
 const pool=fixture('YouTube',[
   media('The next generation of music','ad',0,'Sponsored'),
   media('in the pool','video',1,'The Dreamer Piano'),
   media('Samia - Pool (Stripped)','video',2)
 ],{title:'pool music - YouTube',url:'https://www.youtube.com/results?search_query=pool+music'});
 const loading=fixture('YouTube',[],{browser:true,accessibility:'empty',title:'Too Little Too Late - YouTube',
   url:'https://www.youtube.com/results?search_query=too+little+too+late',lateRows:[media('Too Little Too Late','video',1)]});
 assert.match(await loading.say('play too little too late'),/Playing/);
 assert.equal(loading.state.imageCalls+loading.record.searches.length+loading.record.selections.length,0);
 assert.equal(loading.record.actions.length,1);
 const blenderTitle='Making a 3D Model in Blender';
 const blender=fixture('YouTube',[],{browser:true,pages:{'plain-search':[media('Blender Basics','video',0),media(blenderTitle,'video',1)]}});
 assert.match(await blender.say('play the video called '+blenderTitle+' on YouTube'),/Playing/);
 assert.equal(new URL(blender.record.searches[0]).searchParams.get('search_query'),blenderTitle);
 assert.equal(blender.record.actions[0][1],blenderTitle);
 assert.equal(blender.record.vision.length+blender.record.selections.length+blender.state.imageCalls,0);
 const poolReply=await pool.say('play in the pool on this page');
 assert.match(poolReply,/Playing/);
 assert.equal(pool.record.actions.length,1);
 assert.equal(pool.record.actions[0][1],'in the pool');
 assert.equal(pool.record.searches.length,0);
 assert.match(poolReply,/playback position advanced/);
 assert.equal(pool.record.probes,1);
 assert.equal(pool.record.fullReads,2);
 assert.equal(pool.record.vision.length,0);
 assert.equal(pool.record.inventory,undefined);
 const changed=fixture('YouTube',[media('in the pool','video',1)],{title:'pool music - YouTube',url:'https://www.youtube.com/results?search_query=pool+music',probeUrl:'https://www.youtube.com/watch?v=different'});
 assert.match(await changed.say('play in the pool on this page'),/playback position advanced/);
 assert.equal(changed.record.probes,1);
 assert.ok(changed.record.fullReads>=4,'A changed page needs two fresh matching samples');
 assert.equal(changed.record.actions.length,1);
 for(const blocker of ['Video unavailable','Sign in to confirm your age']){
   const blocked=fixture('YouTube',[media('in the pool','video',1)],{title:'pool music - YouTube',url:'https://www.youtube.com/results?search_query=pool+music',blocker});
   assert.match(await blocked.say('play in the pool on this page'),/unavailable|sign-in/);
   assert.equal(blocked.record.actions.length,1);
   assert.equal(blocked.record.waited,160);
 }
 const stalled=fixture('YouTube',[media('in the pool','video',1)],{title:'pool music - YouTube',url:'https://www.youtube.com/results?search_query=pool+music',frozen:true});
 assert.match(await stalled.say('play in the pool on this page'),/couldn’t verify playback progress/);
 assert.equal(stalled.record.actions.length,1);
 assert.ok(stalled.record.waited<5000);
 assert.ok(pool.record.waited<=500);
 const fairyPage=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/screen-items/youtube-pt-fairy.json'),'utf8'));
 const fairy=fixture('YouTube',fairyPage.rows,{title:fairyPage.title,url:fairyPage.url,ocrByTitle:fairyPage.thumbnailOcr,tileVision:{2:{text:'FAIRY',confidence:.94}}});
 const fairyReply=await fairy.say('play the fairy playlist');
 assert.match(fairyReply,/Playing/);assert.match(fairyReply,/A minha Mix/);assert.match(fairyReply,/thumbnail text includes “FAIRY”/);
 assert.equal(fairy.record.actions.filter(a=>!['navigate','search'].includes(a[0])).length,1);
 assert(fairy.record.traces[0].items.find(i=>i.title==='A minha Mix').thumbnailText==='FAIRY');
 assert(fairy.record.traces[0].items.find(i=>i.title==='A minha Mix').pageText.includes('John Michael Howell'));
 assert(!fairy.record.traces[0].items.find(i=>i.title==='A minha Mix').pageText.includes('FAIRY'),'Thumbnail OCR remains separate from page text.');
 assert.equal(fairy.record.traces[0].items.find(i=>i.title==='A minha Mix').thumbnailConfidence,.94,'Low-confidence local OCR is confirmed with the existing cropped-image vision path.');
 assert(!fairy.record.actions.some(a=>/Sponsored|Patrocinado|Shorts/i.test(a[1]||'')));
 assert(fairy.record.ocr[0].tiles.some(t=>t.title==='A minha Mix'),'OCR must inspect the Portuguese Mix tile even though its title and artists do not contain “fairy”');
 assert(!fairy.record.ocr[0].tiles.some(t=>/Fairy Mix ad|Fairy Shorts/i.test(t.title)),'Ads and Shorts must not be sent for OCR or selected');
 assert.equal(fairy.record.ocr[0].language,'pt');assert.equal(fairy.record.ocr[0].images,false);
 const fairySearches=fairy.record.searches.map(url=>new URL(url));
 assert(fairySearches.some(url=>url.pathname==='/results'),'A named YouTube request searches the current Opera tab before falling back to existing tiles.');
 assert.equal(fairySearches[0].searchParams.get('sp'),'EgIQAw==','Playlist searches use the verified playlist filter first.');
 assert.equal(fairySearches.at(-1).pathname,'/','When search has no match, the resolver returns to the original page for tile/OCR fallback.');
 assert.equal(fairy.state.imageCalls,0,'thumbnail OCR matching must not send a whole-window screenshot');
 assert.equal(fairy.working.aliasOffer?.kind,'media-item');assert.equal(fairy.working.aliasOffer?.phrase,'fairy playlist');
 assert.equal(fairy.working.aliasOffer?.url,null,'algorithmic Mix URLs must not be saved as stable playlist URLs');

 const thumbnailOnlyPage=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/screen-items/youtube-thumbnail-only-fairy.json'),'utf8'));
 const thumbnailOnlyRows=thumbnailOnlyPage.rows.map(row=>({...row,box:row.box.slice()}));thumbnailOnlyRows.find(row=>row.role==='Hyperlink').link='https://www.youtube.com/playlist?list=RDMMfairy-geometry';
 const thumbnailRows=fixture('YouTube',thumbnailOnlyRows,{title:thumbnailOnlyPage.title,url:thumbnailOnlyPage.url,browser:true,ocrByTitle:thumbnailOnlyPage.thumbnailOcr,
   tileVision:{1:{text:'FAIRY',confidence:.93}},pages:{'playlist-search':[],'plain-search':[]}});
 const thumbnailItems=context.buildItems(thumbnailOnlyRows,'YouTube');
 const matchedThumbnail=thumbnailItems.find(i=>i.title==='A minha Mix');
 assert.deepEqual(Array.from(matchedThumbnail.thumbnailBox),[32,120,420,236],'An unlabeled, disabled YouTube thumbnail to the left of its title link must bind to that result card.');
 const thumbnailOnlyReply=await thumbnailRows.say('play the fairy playlist');
 assert.match(thumbnailOnlyReply,/Playing/);assert.match(thumbnailOnlyReply,/A minha Mix/);
 assert.equal(thumbnailRows.record.actions.at(-1)[1],'A minha Mix','The verified accessible result link is activated after thumbnail evidence matches.');
 assert(thumbnailRows.record.ocr.some(call=>call.tiles.some(tile=>tile.title==='A minha Mix'&&JSON.stringify(tile.box)==='[32,120,420,236]')),'Local OCR must crop the thumbnail itself, not the title link.');
 assert(thumbnailRows.record.vision.some(row=>row.id===1),'Uncertain local OCR must be checked with the existing vision support on the thumbnail crop.');

 const uncertainRows=thumbnailOnlyPage.rows.map(row=>({...row,box:row.box.slice()}));uncertainRows.find(row=>row.role==='Hyperlink').link='https://www.youtube.com/playlist?list=RDMMfairy-uncertain';
 const uncertainThumbnail=fixture('YouTube',uncertainRows,{title:thumbnailOnlyPage.title,url:thumbnailOnlyPage.url,ocrByTitle:thumbnailOnlyPage.thumbnailOcr,
   tileVision:{1:{text:'FAIRY',confidence:.42}}});
 const uncertainReply=await uncertainThumbnail.say('play the fairy playlist');
 assert.match(uncertainReply,/low confidence \(0\.60\)/);assert.equal(uncertainThumbnail.record.actions.filter(a=>!['navigate','search'].includes(a[0])).length,0,'Low-confidence thumbnail-only evidence must not launch playback.');

 const noCapture=fixture('YouTube',[{key:'mix-no-image',name:'A minha Mix',role:'Hyperlink',help:'Mix · John Michael Howell',automation:'mix',box:[470,375,430,44],link:'https://www.youtube.com/playlist?list=RDMMfairy'}],
   {browser:true,observeFailure:'The bound window declined capture.',pages:{'playlist-search':[],'plain-search':[]}});
 const noCaptureReply=await noCapture.say('play the fairy playlist');
 assert.match(noCaptureReply,/Thumbnail inspection was unavailable: I could not capture the bound Opera window/);
 assert.match(noCaptureReply,/did not guess or click/);
 assert.equal(noCapture.record.actions.filter(a=>!['navigate','search'].includes(a[0])).length,0,'No thumbnail capture means no invented match or click.');

 const watchPage=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/screen-items/youtube-watch-jane.json'),'utf8'));
 const jane=fixture('YouTube',watchPage.rows,{title:watchPage.title,url:watchPage.url,currentMedia:{title:'Current video · Raids Stage 3',artist:'Current channel',playing:true}});
 const janeReply=await jane.say('now play the music jane');
 assert.match(janeReply,/Playing/);assert.match(janeReply,/The Long Faces - Jane! \(Lyrics\)/);
 assert.match(janeReply,/title matches “jane” and it has a lyrics\/music cue/);
 assert.match(janeReply,/Verified: YouTube watch URL matches; tab title matches; Windows media session reports/);
 assert.equal(jane.record.actions.filter(a=>!['navigate','search'].includes(a[0])).length,1);
 assert.equal(jane.record.actions[0][1],'The Long Faces - Jane! (Lyrics)');
 assert(jane.record.traces[0].items.some(i=>i.type==='song'&&i.musicCue&&i.duration==='23:00'));
 assert.equal(jane.record.traces[0].context.playback.title,'Current video · Raids Stage 3');
 assert(!jane.record.actions.some(a=>/Visit site|Sponsored|accept|decline|join us/i.test(a[1]||'')),'video-frame chat and sponsored items must never become media actions');

 const similar=fixture('YouTube',[media('Fairy Lofi Playlist','playlist',0,'Playlist'),media('Fairy Tale Songs','playlist',1,'Playlist')],{ocr:{1:'FAIRY',2:'FAIRY'}});
 const similarReply=await similar.say('play the fairy playlist');assert.match(similarReply,/Pick one/);assert.match(similarReply,/1\. “Fairy Lofi Playlist”/);assert.match(similarReply,/2\. “Fairy Tale Songs”/);assert.equal(similar.record.actions.length,0);
 assert.equal(similar.working.visualChoice.kind,'media','Ambiguous media candidates must use the visible numbered chooser, not the hidden generic item chooser.');

 const second=fixture('YouTube',[media('Coastal Light','video',0),media('Quiet Garden','video',1)]);
 assert.match(await second.say('play the second video'),/Playing/);assert.match(second.record.actions[0][1],/Quiet Garden/);

 const cat=fixture('YouTube',[media('Coastal Light','video',0),media('Quiet Garden','video',1)],{tileVision:{1:{text:'CAT',confidence:.92,description:'A white cat on a red blanket'},2:{text:'',confidence:.1,description:'Plants in a courtyard'}}});
 assert.match(await cat.say('play the one with the cat'),/Playing/);assert.equal(cat.record.vision.length,1);assert(cat.record.ocr.some(x=>x.images===true));

 const visualFind=fixture('YouTube',[],{browser:true,accessibility:'empty',visualItems:[{title:'Fairy Music Mix',type:'mix',channel:'Lunar Radio',badge:'Mix',thumbnailText:'FAIRY',thumbnailConfidence:.94,musicCue:true,box:[100,100,360,340],thumbnailBox:[100,100,360,250]}]});
 const visualFindReply=await visualFind.say('find me some music');
 assert.match(visualFindReply,/Found “Fairy Music Mix”/);
 assert.equal(visualFind.state.imageCalls,1,'When Chromium exposes no tile tree, one bounded screenshot supplies visual tile bounds.');
 assert.equal(visualFind.record.inventory.length,1);assert.equal(visualFind.record.inventory[0].limit,12);
 assert.equal(visualFind.record.actions.filter(a=>a[0]==='click-point').length,0,'Finding music reports a match without starting it.');

 const visualPlay=fixture('YouTube',[],{browser:true,accessibility:'empty',visualItems:[{title:'The Long Faces - Jane! (Lyrics)',type:'song',channel:'The Long Faces - Topic',duration:'3:52',badge:'Lyrics',musicCue:true,box:[100,120,380,360],thumbnailBox:[100,120,380,230]}]});
 const visualPlayReply=await visualPlay.say('play the music jane');
 assert.match(visualPlayReply,/Playing/);assert.match(visualPlayReply,/The Long Faces - Jane! \(Lyrics\)/);
 assert.equal(visualPlay.state.imageCalls,2,'A second local screenshot rechecks the tile immediately before the click; only the inventory image is sent to the model.');assert.equal(visualPlay.record.inventory.length,1);assert.equal(visualPlay.record.actions.at(-1)[0],'click-point');

 const resultsOcr=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/screen-items/youtube-fairy-results-ocr.json'),'utf8'));
 const results=fixture('YouTube',[],{browser:true,accessibility:'empty',ocrPages:{'/results':resultsOcr}});
 const resultsReply=await results.say('Can you play the music fairy');
 assert.match(resultsReply,/Pick one/);
 assert.equal(results.working.visualChoice.items.length,2,'Read both result titles and exclude the search box, ad, description and printed artwork.');
 assert.match(results.working.visualChoice.items[0].title,/The Poet Album Songs/);
 assert.equal(results.working.visualChoice.items[0].duration,'3:13');
 assert.match(results.working.visualChoice.items[1].channel,/Shooting Star/);
 assert.equal(results.record.inventory,undefined,'Matching local OCR needs no page image sent to the model.');
 assert.equal(results.record.actions.length,0,'A result read only by OCR needs a selection before clicking.');
 results.working.screenChoice=results.working.visualChoice.items[0];
 const resultsPlay=await results.say('play the music fairy (selected visible item: '+results.working.screenChoice.title+')');
 assert.match(resultsPlay,/Playing.*John Michael Howell - Fairy/);
 assert.match(resultsPlay,/YouTube watch URL matches/);
 assert.deepEqual(results.record.actions,[['click-point','John Michael Howell - Fairy (Lyrics) | The Poet Album Songs | English Song']]);

 const originalTile={title:'A minha Mix',type:'mix',channel:'John Michael Howell e outros',thumbnailText:'FAIRY',
   thumbnailConfidence:.94,box:[515,480,425,390],thumbnailBox:[515,480,425,290]};
 const returnedPage=fixture('YouTube',[],{browser:true,accessibility:'empty',visualPages:{'/':[originalTile]},width:1914,height:1079,pageBox:[40,90,1830,940]});
 assert.match(await returnedPage.say('play the fairy playlist'),/Playing.*A minha Mix/);
 assert.deepEqual(returnedPage.record.inventory.map(read=>new URL(read.url).pathname),['/results','/'],
   'Search results cannot consume the original page’s image budget.');
 assert.deepEqual(returnedPage.record.actions,[['click-point','A minha Mix']],
   'The click is mapped from the cropped image back to the full window, including x positions above 1000 pixels.');

 const anchoredMix={key:'anchor-mix',name:'A minha Mix',role:'Hyperlink',help:'Mix · John Michael Howell',automation:'mix',
   box:[860,510,200,30],link:'https://www.youtube.com/playlist?list=RDMManchor'};
 const localHome=fixture('YouTube',[anchoredMix],{browser:true,ocrPages:{'/':{width:1914,height:1079,pageBox:[35,78,1865,945],
   pageLines:[{text:'A minha Mix',box:[860,512,90,17]},{text:'FAIRY',box:[1000,320,165,73]}]}}});
 const originalReply=await localHome.say('play the music fairy');
 assert.match(originalReply,/Possible match: “A minha Mix”/);
 assert.match(originalReply,/low confidence/);
 assert.equal(localHome.record.actions.length,0);
 assert.equal(localHome.working.visualChoice.items[0].key,'anchor-mix');
 localHome.working.screenChoice=localHome.working.visualChoice.items[0];
 assert.match(await localHome.say('play the music fairy (selected visible item: A minha Mix)'),/Playing.*A minha Mix/);
 assert.deepEqual(localHome.record.actions,[['invoke','A minha Mix']]);

 const differentWord=fixture('YouTube',thumbnailOnlyRows,{ocrByTitle:thumbnailOnlyPage.thumbnailOcr,
   tileVision:{1:{text:'MOON',confidence:.99}}});
 const differentReply=await differentWord.say('play the music fairy');
 assert.match(differentReply,/low confidence \(0\.60\)/,'High confidence in another word cannot upgrade the FAIRY reading.');
 assert.equal(differentWord.record.actions.length,0);

 const visibleTracks=Array.from({length:6},(_,index)=>media('Visible Track '+(index+1),'song',index,'3:0'+index+' · Official Audio',{duration:'3:0'+index,musicCue:true}));
 visibleTracks.push(media('Sponsored Fairy Music','video',6,'Patrocinado · music',{isAd:true,isSponsored:true,musicCue:true}),media('Fairy Shorts','short',7,'Shorts',{isShort:true,musicCue:true}));
 const musicChooser=fixture('YouTube',visibleTracks);
 const chooserReply=await musicChooser.say('play some music');
 assert.match(chooserReply,/I can see these 5 music options/);assert.equal(musicChooser.record.actions.length,0,'Sophia waits for the user to choose before clicking.');
 assert.deepEqual(Array.from(musicChooser.working.visualChoice.names,name=>name.split(' · ')[0]),visibleTracks.slice(0,5).map(row=>row.name));
 assert.equal(musicChooser.record.vision.length+musicChooser.record.ocr.length+musicChooser.record.selections.length,0,'Generic visible choices need no OCR or model selection');
 assert.equal(musicChooser.working.visualChoice.items.length,5,'The chooser is capped at five visible candidates.');
 assert(!musicChooser.working.visualChoice.items.some(item=>/Sponsored|Shorts/i.test(item.title)),'Ads and Shorts never appear in the music choices.');
 const chosenTrack=musicChooser.working.visualChoice.items[3];musicChooser.working.screenChoice=chosenTrack;musicChooser.working.visualChoice=null;
 const chosenReply=await musicChooser.say('play some music (selected visible item: '+chosenTrack.title+')');
 assert.match(chosenReply,/Playing “Visible Track 4”/);assert.equal(musicChooser.record.actions.at(-1)[1],'Visible Track 4','The selected visible item is activated through the existing cursor/input path.');
 assert(musicChooser.record.traces.some(trace=>trace.decision.reason==='Showing the visible music candidates for the user to choose'));

 const laufeyRows=[media('Too Little, Too Late by Laufey','song',0,'3:54 · ♫'),media('Fairy Mix','mix',1,'John Michael Howell · Mix')];
 const visibleLaufey=fixture('YouTube',laufeyRows);
 const foundLaufey=await visibleLaufey.say('do you see the ltoo little too late music');
 assert.match(foundLaufey,/Found “Too Little, Too Late”/);
 assert.match(foundLaufey,/Laufey/);
 assert.equal(visibleLaufey.record.searches.length,0,'A “do you see” request resolves the current visible item before searching.');
 assert.equal(visibleLaufey.record.actions.length,0,'A visibility question identifies the item without playing it.');

 const playLaufey=fixture('YouTube',laufeyRows);
 const playedLaufey=await playLaufey.say('play too little too late');
 assert.match(playedLaufey,/Playing “Too Little, Too Late”/);
 assert(!playLaufey.working.visualChoice,'An unrelated Mix must not force a choice when the exact title is visible.');
 assert.equal(playLaufey.record.searches.length,0,'A clear title already visible on the current page is played directly.');
 assert.equal(playLaufey.record.actions[0][1],'Too Little, Too Late by Laufey');

 // Similar titles can tie on word overlap. Keep the actual title ahead of the
 // compact inventory cutoff and never leave the page to resolve this tie.
 const crowded=Array.from({length:26},(_,i)=>media(i===0?'Too Late Too Little (Official Audio)':'Other song '+i,'song',i,'Official Audio'));
 const songTitle='Laufey \u2014 Too Little, Too Late (Official Music Video)';
 const targetSong=media(songTitle,'video',26,'3:54',{link:'https://www.youtube.com/watch?v=target'});
 const onPage=fixture('YouTube',[...crowded,targetSong],{browser:true,height:1600});
 assert.match(await onPage.say('play the music too little too late'),/Playing/);
 assert.deepEqual(onPage.record.actions,[['invoke',songTitle]]);
 assert.equal(onPage.record.searches.length+onPage.record.ocr.length+onPage.state.imageCalls+onPage.record.selections.length,0);
 assert(onPage.record.traces[0].items.length<=25,'The compact inventory size stays bounded.');

 const otherVersion=media('JoJo - Too Little Too Late (Lyrics)','song',27,'3:41',{link:'https://www.youtube.com/watch?v=other'});
 const versions=fixture('YouTube',[...crowded,targetSong,otherVersion],{browser:true,height:1600});
 assert.match(await versions.say('play the song called Too Little Too Late'),/Pick one/);
 assert.equal(versions.record.searches.length+versions.record.actions.length,0);
 assert.deepEqual(Array.from(versions.working.visualChoice.items,i=>i.key),[targetSong.key,otherVersion.key]);
 versions.working.screenChoice=versions.working.visualChoice.items[1];
 assert.match(await versions.say('play the song called Too Little Too Late (selected visible item: '+otherVersion.name+')'),/Playing/);
 assert.deepEqual(versions.record.actions,[['invoke',otherVersion.name]]);
 const duplicate=fixture('YouTube',[targetSong,{...targetSong,key:'copy',box:[5,5,170,70],link:targetSong.link+'&t=10'}]);
 assert.match(await duplicate.say('play Too Little Too Late'),/Playing/);
 assert.equal(duplicate.record.actions.length,1);
 const checkOnly=fixture('YouTube',[...crowded,targetSong],{browser:true,height:1600});
 assert.match(await checkOnly.say('do you see the song Too Little Too Late on my screen?'),/Found .*Laufey/);
 assert.equal(checkOnly.record.actions.length+checkOnly.record.searches.length,0);
 const missingTitle=fixture('YouTube',[media('Other music','song',0)],{browser:true});
 await missingTitle.say('play the song Too Little Too Late on my screen');
 assert.equal(missingTitle.record.searches.length+missingTitle.record.actions.length,0,'A screen-specific request must stay on the page.');
 const fromText=fixture('YouTube',[{role:'Text',name:songTitle,key:'plain-text',box:[50,490,300,30]}],{browser:true});
 assert.match(await fromText.say('play the music too little too late'),/title.*playable/i);
 assert.equal(fromText.record.searches.length+fromText.record.actions.length,0,'Plain text alone cannot authorize clicking a location.');

 const textWithCard=fixture('YouTube',fromText.state.rows,{browser:true,visualItems:[
   {title:songTitle,type:'song',box:[100,100,380,360],musicCue:true}
 ]});
 assert.match(await textWithCard.say('play the music too little too late'),/Playing/);
 assert.equal(textWithCard.record.searches.length,0);
 assert.deepEqual(textWithCard.record.actions,[['click-point',songTitle]]);
 assert.equal(textWithCard.state.imageCalls,2,'A visual card is checked again before the click.');
 const cachedOldUrl=fixture('YouTube',[targetSong],{browser:true,height:1600});
 cachedOldUrl.memory.set('sophia-music-query-cache.v1',JSON.stringify([{app:'youtube',phrase:'music too little too late',
   url:otherVersion.link,title:otherVersion.name,type:'song',savedAt:Date.now()}]));
 assert.match(await cachedOldUrl.say('play the music too little too late'),/Playing/);
 assert.deepEqual(cachedOldUrl.record.actions,[['invoke',songTitle]]);
 assert.equal(cachedOldUrl.record.searches.length,0,'A saved URL cannot preempt the requested title on screen.');

 const stale=fixture('YouTube',[targetSong,otherVersion],{browser:true,height:1600});
 await stale.say('play the music Too Little Too Late');
 stale.working.screenChoice=stale.working.visualChoice.items[0];
 stale.state.rows=[{...targetSong,link:'https://www.youtube.com/watch?v=changed'}];stale.state.stamp++;
 assert.match(await stale.say('play the music Too Little Too Late (selected visible item: '+songTitle+')'),/no longer visible/);
 assert.equal(stale.record.actions.length+stale.record.searches.length,0,'A reused control with a different video is not the selected result.');
 const newPage=fixture('YouTube',[],{browser:true,pages:{'plain-search':[...crowded,targetSong]},height:1600});
 assert.match(await newPage.say('play the music too little too late'),/Playing/);
 assert.equal(newPage.record.searches.length,1);
 assert.deepEqual(newPage.record.actions,[['invoke',songTitle]]);
 const refreshed=fixture('YouTube',[...crowded,targetSong],{browser:true,height:1600});
 await refreshed.say('do you see the song Other Song 1?');
 assert.match(await refreshed.say('play too little too late'),/Playing/);
 assert.deepEqual(refreshed.record.actions,[['invoke',songTitle]],'The same cached page can be queried for a different title.');
 const sameName=fixture('YouTube',[targetSong,{...targetSong,key:'another',box:[targetSong.box[0],targetSong.box[1]-120,244,118],link:otherVersion.link}]);
 assert.match(await sameName.say('play too little too late'),/Pick one/);
 assert.equal(sameName.record.actions.length,0);
 assert.equal(new Set(sameName.working.visualChoice.names).size,2,'Distinct videos with the same title need distinguishable labels.');
 const blocked=fixture('YouTube',[media(songTitle,'video',0,'Sponsored'),media(songTitle,'short',1,'Shorts'),otherVersion]);
 assert.match(await blocked.say('play Too Little Too Late'),/Playing/);
 assert.deepEqual(blocked.record.actions,[['invoke',otherVersion.name]]);
 const doNotGuess=fixture('YouTube',[crowded[0]],{browser:true});
 await doNotGuess.say('play the music Too Little Too Late on this page');
 assert.equal(doNotGuess.record.actions.length+doNotGuess.record.searches.length,0,'Word overlap alone is insufficient for a visible named song.');

 const search=fixture('YouTube',[media('Winter piano','video',0)],{pages:{'plain-search':[media('Fairy Sleep Mix Playlist','playlist',0,'Playlist',{link:'https://www.youtube.com/playlist?list=PLfairy123'})]}});
 assert.match(await search.say('play the fairy playlist'),/Playing/);
 const resultSearches=search.record.searches.filter(url=>new URL(url).pathname==='/results');
 assert.deepEqual(resultSearches.map(url=>new URL(url).searchParams.has('sp')),[true,false]);
 assert.equal(new URL(resultSearches[0]).searchParams.get('sp'),'EgIQAw==');
 assert.equal(new URL(resultSearches[0]).searchParams.get('search_query'),'fairy playlist');

 const searchedPlaylist=fixture('YouTube',[media('Nothing related','video',0)],{pages:{'playlist-search':[media('Fairy Mix','mix',0,'Mix')]}});
 assert.match(await searchedPlaylist.say('play a fairy playlist'),/Playing/);
 const filteredUrl=searchedPlaylist.record.searches.find(url=>new URL(url).searchParams.has('sp'));
 assert.equal(new URL(filteredUrl).searchParams.get('sp'),'EgIQAw==');assert.equal(new URL(filteredUrl).searchParams.get('search_query'),'fairy playlist');

 const musicSearch=fixture('YouTube',[],{ytdlpEnabled:true,ytDlp:[{id:'jane-id',title:'The Long Faces - Jane! (Lyrics)',channel:'The Long Faces - Topic',durationSeconds:232,link:'https://www.youtube.com/watch?v=fixture-jane'}],playOnNavigate:{title:'The Long Faces - Jane! (Lyrics)',link:'https://www.youtube.com/watch?v=fixture-jane'}});
 const musicReply=await musicSearch.say('now play the music jane');
 assert.match(musicReply,/Playing/);assert.match(musicReply,/The Long Faces - Jane! \(Lyrics\)/);assert.equal(musicSearch.record.ytdlpCalls,1);
 assert(musicSearch.record.searches.some(url=>new URL(url).pathname==='/results'),'Search page is tried before optional yt-dlp.');
 assert(musicSearch.record.searches.some(url=>new URL(url).pathname==='/watch'),'Selected yt-dlp result opens directly in the same tab.');

 const offeredTitle='Michael Jackson - Beat It (Official 4K Video)',offeredLink='https://www.youtube.com/watch?v=abcdefghijk';
 const offered=fixture('YouTube',[],{browser:true,url:'https://www.youtube.com/results?search_query=beat+it',title:'beat it - YouTube',ytdlpEnabled:true,ytDlp:[
   {id:'beat-it',title:offeredTitle,channel:'Michael Jackson',durationSeconds:258,link:offeredLink},
   {id:'beat-it-cover',title:offeredTitle,channel:'MJ Fan Uploads',durationSeconds:258,link:'https://www.youtube.com/watch?v=lmnopqrstuv'}],
   playOnNavigate:{title:offeredTitle,link:offeredLink},frozen:true});
 const firstOfferReply=await offered.say('play beat it');assert.match(firstOfferReply,/Choose a number/);
 const offeredItem=offered.working.visualChoice.items[0];
 offered.working.screenChoice=offeredItem;
 const offeredReply=await offered.say('play beat it (selected visible item: '+offeredItem.title+')');
 assert.match(offeredReply,/Playing/);assert.match(offeredReply,/Beat It/);
 assert.match(offeredReply,/selected YouTube link and matching player title are active/,'An exact selected watch URL and active matching player are sufficient without a moving playback clock.');
 assert.equal(offered.record.searches.at(-1),offeredLink,'The numbered choice must open the selected YouTube watch URL directly.');
 assert(!offered.working.visualChoice,'The pending result list is cleared after selection.');

 const disabledDlp=fixture('YouTube',[],{ytdlpEnabled:false});
 await disabledDlp.say('play the song jane');assert.equal(disabledDlp.record.ytdlpCalls,0,'The optional resolver must never run while off.');
 const failedDlp=fixture('YouTube',[],{ytdlpEnabled:true,ytDlpError:true});
 await failedDlp.say('play the song jane');assert.equal(failedDlp.record.ytdlpCalls,1);assert(failedDlp.record.notes.some(row=>row[0]==='yt-dlp search unavailable'),'A failed yt-dlp lookup is logged while the page resolver continues.');

 const cachedMusic=fixture('YouTube',[media('Jane! (Lyrics)','song',0,'Official Audio · 3:30',{duration:'3:30',link:'https://www.youtube.com/watch?v=stable-jane'})]);
 assert.match(await cachedMusic.say('play the music jane'),/Playing/);
 const afterFirstSearches=cachedMusic.record.searches.filter(url=>new URL(url).pathname==='/results').length;
 assert.match(await cachedMusic.say('play the music jane'),/Playing/);
 assert.equal(cachedMusic.record.searches.filter(url=>new URL(url).pathname==='/results').length,afterFirstSearches,'A confirmed repeat should reuse its saved URL without a new search.');

 const longSong=fixture('YouTube',[media('Fairy Music Compilation 23:00','song',0,'Official Audio',{duration:'23:00',musicCue:true,link:'https://www.youtube.com/watch?v=long-fairy'})],{confirmLongMusic:false});
 const longReply=await longSong.say('play the music fairy');
 assert.match(longReply,/paused before playing/i);assert.equal(longSong.record.longConfirmations.length,1);assert.equal(longSong.record.actions.length,0,'An unusually long result needs approval before clicking.');

 const alias={app:'youtube',kind:'media-item',phrase:'fairy playlist',meaning:'A minha Mix',type:'mix',url:'',artists:'John Michael Howell, Chris Grey, Sia',badge:'Mix',thumbnailWords:'FAIRY'};
 const currentMix=media('A minha Mix · 2026','mix',0,'Mix · John Michael Howell, Chris Grey, Sia e outros',{link:'https://www.youtube.com/playlist?list=RDMMnew',thumbnailBox:[20,100,244,86]});
 const remembered=fixture('YouTube',[currentMix],{glossary:[alias],ocr:{1:'FAIRY'}});
 assert.match(await remembered.say('play the fairy playlist'),/A minha Mix · 2026/);assert.equal(remembered.record.searches.length,0);assert.equal(remembered.working.aliasOffer,undefined);

 for(const [label,language] of [['Pesquisar','pt'],['Rechercher','fr'],['Search','en']]){
   const localized=fixture('YouTube',[{key:'search-label',name:label,role:'Text',help:'',automation:'',box:[20,10,60,20]},media('Unknown tile','video',0)],{ocr:{1:'unmatched'}});
   await localized.say('play something with a dragon');assert.equal(localized.record.ocr[0].language,language);
 }

 const spot=fixture('Spotify',[media('Silver Rain by Maya','song',0),media('Night Train by Cleo','song',1)]);
 const spotifyOptions=await spot.say('play the song Silver Rain by Maya on Spotify');assert.match(spotifyOptions,/Pick one/);assert.match(spotifyOptions,/Silver Rain/);assert.match(spotifyOptions,/Night Train/);
 const spotifyChoice=spot.working.visualChoice.items[0];spot.working.screenChoice=spotifyChoice;spot.working.visualChoice=null;
 assert.match(await spot.say('play the song Silver Rain by Maya on Spotify (selected visible item: '+spotifyChoice.title+')'),/Playing/);
 assert.equal(spot.record.traces[0].items[0].artist,'Maya');

 const invalid=fixture('YouTube',[media('Coastal Light','video',0,'3:10'),media('Quiet Garden','video',1,'4:20')],{invalid:true});
 await assert.rejects(invalid.say('click the control'),/outside the visible list/);assert.equal(invalid.record.actions.length,0);
 const fail=fixture('YouTube',[media('Fairy Lofi Playlist','playlist',0)],{noChange:true,ocr:{1:'FAIRY'}});
 assert.match(await fail.say('play the fairy playlist'),/couldn’t verify/);assert.deepEqual(fail.record.actions.map(a=>a[0]),['invoke','click']);

 // A video the user started: nothing is remembered, but the page's own player is enough to pause or skip without the AI.
 const watching=track=>{
   const page=fixture('YouTube',['Pause','Next'].map((name,n)=>({key:name,name,role:'Button',help:'',automation:'transport',box:[20+n*80,420,65,30]})),{browser:true,title:'Coastal Light - YouTube',url:'https://www.youtube.com/watch?v=coast'});
   Object.assign(page.state,{track,playing:true});
   context.recentTarget=()=>({target:'window:22:'+page.record.id,label:'youtube',site:true});return page;
 };
 const asked=page=>page.record.selections.length+page.record.vision.length+page.record.searches.length+page.state.imageCalls;
 const own=watching('Coastal Light');
 assert.match(await own.say('pause it'),/^Paused “Coastal Light”/);
 assert.equal(own.working.screenSubject.title,'Coastal Light');
 assert.match(await own.say('play the next one'),/^Playing “Next track/);
 assert.deepEqual(own.record.actions,[['invoke','Pause'],['invoke','Next']]);assert.equal(asked(own),0);
 // Without a player title, or in a window Moon did not open, nothing is pressed.
 const quiet=watching('');
 assert.equal(await quiet.say('play the next one'),null);assert.equal(quiet.record.actions.length,0);
 const other=watching('Coastal Light');context.recentTarget=()=>({target:'window:1:1',label:'youtube',site:true});
 assert.equal(await other.say('pause it'),null);
 context.recentTarget=()=>({target:'window:22:'+other.record.id,label:'Notepad',site:false});
 assert.equal(await other.say('pause it'),null);assert.equal(other.record.actions.length,0);
 delete context.recentTarget;

 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log('Verified on-screen music inventory and five-choice selection, cursor-bound activation, thumbnail OCR, ad/Shorts exclusion, optional yt-dlp fallback, query cache, long-item approval, playlist filtering, localized labels, saved aliases, and playback verification.');
})().catch(error=>{console.error(error);process.exitCode=1;});
