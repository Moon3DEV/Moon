'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
const requestBody=raw=>String(raw||'').trim()
  .replace(/^(?:(?:can|could|would|will) you(?: please)?\s+|please\s+)/i,'')
  .replace(/[.!?]+$/,'').trim();
const memory=new Map(),context=vm.createContext({
  requestBody,console,URL,setTimeout,Date,Map,Set,localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)},
  window:{},working:{screenSubject:null},recentTarget:()=>null,lastOpenedTarget:null,followupTarget:()=>null
});
vm.runInContext(fs.readFileSync(path.join(root,'ui/screen-items.js'),'utf8'),context);
function installFunction(file,start,next){
  const source=fs.readFileSync(path.join(root,file),'utf8'),from=source.indexOf(start),to=source.indexOf(next,from);
  assert(from>=0&&to>from,'Could not locate '+start);
  vm.runInContext(source.slice(from,to),context);
}
installFunction('ui/requests.js','function screenRequest(text){','function webResearchRequest(text){');
installFunction('ui/requests.js','function webResearchRequest(text){','function screenCaptureAction(raw){');
installFunction('ui/requests.js','function screenCaptureAction(raw){','async function researchWeb(raw){');
installFunction('ui/agent.js','function requestedDisplayHint(task){','function agentDestination(');
installFunction('ui/agent.js','function agentIntent(words){','async function agentPermission(');

for(const phrase of ['Can you see my screen?','Can you see what is on my second screen?','Show me what is on my screen','What do you see on my desktop?','look at the other monitor'])
  assert.equal(context.screenRequest(phrase),true,'Screen read should route: '+phrase);
for(const phrase of ["I've got an error on my PC, can you see it?", "There's a warning on my screen. Could you read it?", "I just got a popup, can you check it?"])
  assert.equal(context.screenRequest(phrase),true,phrase);
for(const phrase of ["I got an error yesterday", "There's a popup, can you dismiss it?", "I got an error in my code, can you fix it?"])
  assert.equal(context.screenRequest(phrase),false,phrase);
assert.equal(context.screenRequest('Can you open a screen recording?'),false);
assert.equal(context.requestedDisplayHint('look at the other monitor'),'2');
assert.equal(context.screenCaptureAction('can you see my second screen'),'screen-2');
assert.equal(context.screenCaptureAction('can you see my screen'),'screen');

assert.equal(context.itemIntent('find me some music')?.mediaSearch,true);
const visibleMusic=context.itemIntent('do you see the ltoo little too late music');
assert.equal(visibleMusic?.verb,'find');
assert.equal(visibleMusic?.visibleReference,true);
assert.match(visibleMusic?.phrase,/ltoo little too late music/i);
assert.equal(context.agentIntent('do you see the ltoo little too late music').app,'Opera GX');
assert.equal(context.webResearchRequest('find me some music'),false,'Media discovery belongs to the screen-item resolver, not public-web research.');
assert.equal(context.webResearchRequest('find me a recipe for dinner'),true,'Ordinary web research must retain its existing route.');
assert.equal(context.webResearchRequest('search the web for current music festivals'),true);
assert.equal(context.agentIntent('find me some music').app,'Opera GX');
assert.equal(context.agentIntent('play the fairy playlist').app,'Opera GX');
assert.equal(context.agentIntent('play too little too late').app,'Opera GX','A title-only play request uses the current media browser.');
context.working.screenSubject={window:'window:music-player',app:'YouTube'};
assert.equal(context.agentIntent('play it').app,'window:music-player','A short follow-up stays bound to the remembered media window.');
console.log('PASS natural music requests, direct screen reads and monitor selection route correctly.');

// Exercise the real normalization and local router before any planner fallback.
installFunction('ui/jobs.js','function requestBody(','function desktopStep(');
installFunction('ui/requests.js','function playbackRequest(','function screenRequest(');
installFunction('ui/requests.js','async function answerScreen(','document.addEventListener(\'submit\'');
vm.runInContext(fs.readFileSync(path.join(root,'ui/task-router.js'),'utf8'),context);
context.assistantName=()=> 'Sophie';
const trouble='Im having a error on my pc can you see it?';
for(const q of [trouble,"I'm getting an error on my PC, can you see it?",'Sophie, read this popup','What does this error mean?','Check my screen for a warning']){
  assert.equal(context.screenRequest(q),true,q);
  assert.equal(context.routeTaskRequest(context.requestBody(q),q).kind,'local',q);
}
for(const q of ['Do not look at my screen','What does error 404 mean?','How do I fix this error?','Dismiss this popup','Read this popup then click OK','What is this box?','Check display 20','Explain screen recording']){
  assert.equal(context.screenRequest(q),false,q);
}
for(const q of ['Find my notes','Find my screenshots','Look up my documents','Search for my photos']){
  assert.equal(context.webResearchRequest(q),false,q);
}
assert.equal(context.webResearchRequest('Search the web for screenshot editors'),true);
for(const [q,op] of [['Turn up the music','volume-up'],['Lower my volume','volume-down'],['Volume up','volume-up'],['Make it a bit quieter','volume-down'],['Set volume to thirty percent','volume-set-30'],['Set volume to 0%','volume-set-0']]){
  assert.equal(context.playbackRequest(q),op,q);
  assert.equal(context.routeTaskRequest(q).kind,'local',q);
}
for(const q of ['Turn the music','Put my audio','Set volume to 101%','Turn it off','Do not raise the volume','Raise my volume then open notes']){
  assert.equal(context.playbackRequest(q),null,q);
}
async function checkReadOnly(){
  vm.runInContext(fs.readFileSync(path.join(root,'ui/chatgpt.js'),'utf8'),context);
  context.provider={value:'claude'};
  context.byId=id=>{assert.equal(id,'chatgpt-model');return {value:'account-model'}};
  const calls=[];
  let denied;
  Object.assign(context,{providerReady:Promise.resolve(),isClaude:()=>true,claudeModel:{value:'mock'},sequence:1,
    consent:async kind=>{calls.push(kind);return kind!==denied;},
    native:async(cmd,args)=>{assert.equal(cmd,'desktop');calls.push(args.action);return {image:'fake'};},
    modelCall:async opts=>{assert.equal(opts.desktopTools,false);assert.equal(opts.snapshot,'fake');calls.push('answer');},
    clearScreen:()=>{context.screenImage='';},newReplyStream:()=>null,finishReplyStream:()=>true});
  for(const [q,op] of [[trouble,'screen'],['Read the warning on monitor two','screen-2'],['Check display 3','screen-3']]){
    assert.equal(context.screenRequest(q),true,q);
    await context.answerScreen(q,1);
    assert.deepEqual(calls.splice(0),['Screen snapshot',op,'Claude API','answer']);
  }
  context.provider.value='chatgpt';
  context.isClaude=()=>false;
  context.modelCall=async opts=>{
    assert.equal(opts.chatgpt,true);assert.equal(opts.cloud,true);
    assert.equal(opts.model,'account-model');assert.equal(opts.desktopTools,false);
    calls.push('answer');
  };
  await context.answerScreen(trouble,1);
  assert.deepEqual(calls.splice(0),['Screen snapshot','screen','ChatGPT','answer']);
  denied='Screen snapshot';
  await context.answerScreen(trouble,1);
  assert.deepEqual(calls.splice(0),['Screen snapshot']);
  denied='ChatGPT';
  await context.answerScreen(trouble,1);
  assert.deepEqual(calls.splice(0),['Screen snapshot','screen','ChatGPT']);
  assert.equal(context.screenImage,'');
  console.log('PASS read-only troubleshooting, consent boundaries, personal search and volume routing.');
}
checkReadOnly().catch(error=>{console.error(error);process.exitCode=1;});
