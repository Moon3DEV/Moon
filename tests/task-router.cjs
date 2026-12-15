const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const box={
 parseStreamingTask:text=>/netflix.*last show/i.test(text)?{app:'netflix',profile:'Moon'}:null,
 matchedPlaybook:text=>/youtube/i.test(text)?{id:'youtube'}:/spotify/i.test(text)?{id:'spotify'}:null,
 routeDesktopRequest:text=>/open (?:the )?browser/i.test(text)?{step:{op:'open',target:'Opera GX'}}:null,
 conversationalIntent:text=>/join roblox/i.test(text)?[{op:'join',target:'Roll Your Heroes'}]:null,
 workflowSteps:text=>/open youtube and then focus notepad/i.test(text)?[{op:'navigate',target:'https://www.youtube.com'},{op:'focus',target:'Notepad'}]:/ and then /i.test(text)?[{op:'open',target:'Notepad'},{op:'close',target:'Notepad'}]:null,
 interpretation:{target_app:'active'},recentTarget:()=>null,working:{playbook:'youtube'},playbookRegistry:[{id:'youtube'},{id:'netflix'},{id:'spotify'}],
 playbookTarget:book=>['netflix','youtube','disney-plus','prime-video','youtube-music'].includes(book.id)?'Opera GX':book.id==='spotify'?'Spotify':book.id,escapeRegExp:s=>s,
};vm.createContext(box);vm.runInContext(fs.readFileSync(path.join(__dirname,'../ui/task-router.js'),'utf8'),box);
assert.equal(box.routeTaskRequest('','open Netflix on Moon account and play my last show').kind,'playbook');
const stream=box.routeTaskRequest('','open Netflix on Moon account and play my last show');assert.equal(stream.playbook,'netflix');
const desk=box.routeTaskRequest('open the browser','open the browser');assert.equal(desk.kind,'desktop');
const intent=box.routeTaskRequest('join roblox Roll Your Heroes','join roblox Roll Your Heroes');assert.equal(intent.kind,'intent');
const streamQuery=box.routeTaskRequest('play Fairy Playlist on Spotify','play Fairy Playlist on Spotify');assert.equal(streamQuery.kind,'playbook');assert.equal(streamQuery.playbook,'spotify');
const workflow=box.routeTaskRequest('open notepad and then close it','open notepad and then close it');assert.equal(workflow.kind,'workflow');
const crossApp=box.routeTaskRequest('open youtube and then focus notepad','open YouTube and then focus Notepad');assert.equal(crossApp.kind,'workflow');assert.deepEqual(JSON.parse(JSON.stringify(crossApp.steps)),[{op:'navigate',target:'https://www.youtube.com'},{op:'focus',target:'Notepad'}]);
assert.equal(box.routeTaskRequest('play that','play that').playbook,'youtube');
box.working.playbook='netflix';
const recentSeries=box.routeTaskRequest('play what I was watching','play what I was watching');
assert.equal(recentSeries.kind,'playbook');assert.equal(recentSeries.playbook,'netflix');assert.equal(recentSeries.goal,'play what I was watching');
const openedYouTube=box.routeTaskRequest('open YouTube','open YouTube');
assert.equal(openedYouTube.kind,'playbook');assert.equal(openedYouTube.playbook,'youtube');
box.working.playbook=openedYouTube.playbook;
const fairyPlaylist=box.routeTaskRequest('play the fairy playlist','play the fairy playlist');
assert.equal(fairyPlaylist.kind,'playbook');assert.equal(fairyPlaylist.playbook,'youtube');assert.equal(fairyPlaylist.target,'Opera GX');assert.equal(fairyPlaylist.goal,'play the fairy playlist');
console.log(JSON.stringify({routing:[
 {request:'play what I was watching',route:recentSeries.kind,playbook:recentSeries.playbook,target:recentSeries.target,trace:'Router decision · Matched playbook · netflix → interact with Opera GX'},
 {request:'open YouTube',route:openedYouTube.kind,playbook:openedYouTube.playbook,target:openedYouTube.target,trace:'Router decision · Matched playbook · youtube → interact with Opera GX'},
 {request:'play the fairy playlist',route:fairyPlaylist.kind,playbook:fairyPlaylist.playbook,target:fairyPlaylist.target,trace:'Router decision · Reused active playbook · youtube → interact with Opera GX'}
]},null,2));
console.log('PASS understanding output enters one router for streaming, app actions, workflows and follow-ups.');
(async()=>{
  box.working={playbook:'youtube',task:{goal:'old failed request',phase:'failed',lastResults:[{step:'old step',result:'stale'}]},counters:{steps:4,images:2,tokens:90,estimatedTokens:100}};
  box.storeWorking=()=>{};box.saveStep=()=>{};box.plannedStep=(op,target)=>({op,target});
  let started;
  box.runJob=async steps=>{started=steps;};
  await box.dispatchTaskRoute({kind:'desktop',goal:'open Notepad',route:{step:{op:'open',target:'Notepad'}}});
  assert.equal(box.working.task.phase,'routed');
  assert.deepEqual(JSON.parse(JSON.stringify(box.working.task.lastResults)),[],'A new request must not inherit results from a failed task.');
  assert.equal(box.working.task.goal,'open Notepad');
  assert.equal(box.working.counters.steps,0);
  assert.equal(started[0].target,'Notepad');
  console.log('PASS a new request starts a clean task checkpoint after a previous failure.');
})().catch(error=>{console.error(error);process.exitCode=1;});

// Exercise the real step builders. Single-app adapters must not swallow a later step.
{
  const read=name=>fs.readFileSync(path.join(__dirname,'../ui/'+name+'.js'),'utf8');
  const scope=vm.createContext({URL,aliases:{youtube:'https://www.youtube.com'},frameNames:['Notes','Calculator','Timer'],
    routeDesktopRequest:()=>({reply:'single app'}),parseStreamingTask:()=>null});
  for(const [file,from,to] of [['jobs','function desktopStep(','function parseJob('],['intent','const websites=',"let recentGame="],['requests','function requestedFrame(','function arithmeticRequest(']]){
    const src=read(file);
    vm.runInContext(src.slice(src.indexOf(from),src.indexOf(to)),scope);
  }
  scope.localStorage={getItem:()=>null};
  vm.runInContext(read('screen-items'),scope);
  vm.runInContext(read('task-router'),scope);
  assert.equal(scope.plannedStep('interact','opera | find the open YouTube tab').target,'Opera GX');
  assert.throws(()=>scope.plannedStep('interact','unknown | extra instructions'),/one app/);
  const plan=text=>scope.routeTaskRequest(text);
  const summary=text=>Array.from(plan(text).steps,s=>[s.op,s.target,s.goal||'']);
  assert.deepEqual(summary('open YouTube, play "Wait and Close It" then focus Notepad'),[
    ['navigate','https://www.youtube.com/',''],['interact','active','play "Wait and Close It"'],['focus','Notepad','']]);
  assert.deepEqual(summary('launch Spotify then play Too Little Too Late and then open Calculator'),[
    ['open','Spotify',''],['interact','Spotify','play Too Little Too Late'],['frame','calculator','']]);
  assert.deepEqual(summary('open Notepad then focus Discord and minimize it'),[
    ['open','Notepad',''],['focus','Discord',''],['minimize','Discord','']]);
  assert.deepEqual(summary('open Notepad and click File in that window then focus Opera GX'),[
    ['open','Notepad',''],['interact','Notepad','click File in that window'],['focus','Opera GX','']]);
  assert.deepEqual(summary('visit YouTube then search for acoustic covers then switch to Discord'),[
    ['navigate','https://www.youtube.com/',''],['interact','active','search for acoustic covers'],['focus','Discord','']]);
  assert.deepEqual(summary(scope.normalizeTaskText('can u opne YouTube then play "Thje Song" then focus Notepad')),[
    ['navigate','https://www.youtube.com/',''],['interact','active','play "Thje Song"'],['focus','Notepad','']]);
  assert.deepEqual(summary('visit YouTube then search for acoustic covers then click Filters'),[
    ['navigate','https://www.youtube.com/',''],['interact','active','search for acoustic covers'],['interact','active','click Filters']]);
  assert.deepEqual(summary('open YouTube and play too little too late'),[
    ['navigate','https://www.youtube.com/results?search_query=too+little+too+late',''],['interact','active','play too little too late']]);
  assert.equal(summary('open YouTube then play my playlist')[0][1],'https://www.youtube.com/');
  assert.equal(summary('open YouTube and play the video called Making a 3D Model in Blender')[0][1],'https://www.youtube.com/results?search_query=Making+a+3D+Model+in+Blender');
  const chain=plan('open Notepad then click File then click Settings in it then focus Spotify then press Search');
  assert.deepEqual(Array.from(chain.steps,s=>[s.target,!!s.useOpenedWindow]),[
    ['Notepad',false],['Notepad',true],['Notepad',true],['Spotify',false],['Spotify',true]]);
  assert.notEqual(plan('open Notepad then click File if available').kind,'workflow');
  assert.match(plan('open Notepad then play Fairy').route.reply,/Which app/);
  assert.match(plan('open Notepad then visit YouTube then close it').route.reply,/Which app/);
  assert.match(plan(Array(17).fill('open Notepad').join(' then ')).route.reply,/16 steps/);
  assert.equal(plan('open Notepad').route.reply,'single app');
  console.log('PASS cross-app planning, quoted titles, scoped actions, target changes and ambiguity.');
}
