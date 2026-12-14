const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const root=require('node:path').join(__dirname,'../ui/');
const files=new Map(),turns=[],calls=[];
const box={
  byId:()=>({value:''}),localStorage:{getItem:key=>files.get(key),setItem:(key,value)=>files.set(key,value)},
  working:{},storeWorking(){},sequence:0,busy(){},statusText(){},launchTarget:'',providerName:()=>'',browserField:{value:'Opera GX'},
  consent:async()=>true,turn:(who,text)=>turns.push(text),
};
vm.createContext(box);
for(const file of ['playbooks/streaming.js','streaming.js'])vm.runInContext(fs.readFileSync(root+file,'utf8'),box);
const json=value=>JSON.parse(JSON.stringify(value));
const raw='open netflix on moon account and play my recent serie';
const task=box.parseStreamingTask(raw);
assert.deepEqual(json(task),{app:'netflix',profile:'moon',phrase:'moon account',target:'recent',series:true,needsProfile:false});
for(const text of ['hey open Netflix for me on Moon account and play the last thing he watched','open Netflix, go on my Moon account, play the latest series I watched','open netflix, select profile Moon then resume what I was watching']){
  assert.equal(box.parseStreamingTask(text).profile.toLowerCase(),'moon');
}
assert.equal(box.parseStreamingTask('open Netflix'),null);
assert.equal(box.parseStreamingTask('open Netflix on Moon account and play Stranger Things'),null);
assert.equal(box.parseStreamingTask('open disney on Kids account and play my last show',[{id:'disney'}],{}).profile,'Kids');
const show={path:'/watch/123',title:'Example series',kind:'series'};
const film={path:'/watch/789',title:'Example movie',kind:'movie'};
const invoke=report=>async (command,payload)=>{
  calls.push({command,payload});
  assert.equal(command,'launch');assert.equal(payload.operation,'stream-netflix');
  assert.equal(payload.target.split('|')[1],'Opera GX');return JSON.stringify(report);
};
async function test(){
  await box.runStreaming({...task,goal:raw},null,invoke({state:'login',phase:'Open',message:'Please sign in.'}));
  assert.equal(box.working.streaming.goal,raw);
  assert.deepEqual(json(box.streamReply('continue')),{resume:true});
  await box.runStreaming(box.working.streaming,box.streamReply('continue'),invoke({state:'profile',phase:'Choose profile',profiles:['Moon','Kids'],message:'Which profile?'}));
  assert.equal(calls.at(-1).payload.target.split('|')[2],'resume');
  assert.deepEqual(json(box.streamReply('choose Moon')),{profile:'Moon'});
  await box.runStreaming(box.working.streaming,box.streamReply('choose Moon'),invoke({state:'done',phase:'Verify',candidates:[show,film],choice:show.path,message:'Playing Example series.'}));
  assert.equal(box.working.streaming,undefined);
  assert.equal(box.working.aliasOffer?.phrase,'moon account','new aliases must be offered for approval instead of saved silently');
  files.set('sophia-glossary.v1',JSON.stringify([{app:'netflix',phrase:'moon account',meaning:'Moon',source:'Saved after Sophia offered an alias'}]));
  assert.equal(box.parseStreamingTask('open netflix on moon account and play my last show').profile.toLowerCase(),'moon');
  await box.runStreaming({...task},null,invoke({state:'movie',phase:'Play',candidates:[film,show],choice:film.path,message:'The first item is a movie. Play it anyway?'}));
  assert.equal(box.streamReply('no'),null);
  assert.deepEqual(json(box.streamReply('yes')),{choice:film.path});
  await box.runStreaming(box.working.streaming,box.streamReply('yes'),invoke({state:'done',phase:'Verify',message:'Playing Example movie.'}));
  assert.deepEqual(calls.at(-1).payload.target.split('|').slice(2),['choose',film.path,'series',film.title]);
  await box.runStreaming({...task},null,invoke({state:'choice',phase:'Find title',candidates:[show,film],message:'Two titles. Which?'}));
  assert.deepEqual(json(box.streamReply('2')),{choice:film.path});
  console.log(JSON.stringify({continueWatching:{items:[show,film],chosen:show.path},movieFirst:{items:[film,show],proposed:film.path,playedBeforeApproval:false}},null,2));
  console.log('Passed generic parsing, login resume, profile selection, stored alias, movie consent and conflicting-title selection using fixtures.');
}
test().catch(error=>{console.error(error);process.exitCode=1;});
