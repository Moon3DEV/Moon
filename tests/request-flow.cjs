'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=name=>fs.readFileSync(__dirname+'/../ui/'+name+'.js','utf8');
const calls=[],storage=new Map(),form={},question={value:'',addEventListener(){},oninput(){}};
let deniedConsent='';
let submit;
const box=vm.createContext({
  console,URL,window:{addEventListener(){}},question,byId:()=>form,
  document:{querySelector:()=>null,addEventListener:(type,fn)=>{if(type==='submit')submit=fn;}},
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  setInterval(){},clearTimeout(){},setTimeout,Date,
  targetContext:null,lastOpenedTarget:null,awaitingTarget:null,clarifiedTarget:null,subject:'',toolBatch:{frames:[]},
  lastWindow:'',newestSite:'',cleanTimer:0,originalTask:'',screenImage:'',fileAttachment:null,pendingJob:null,
  wordCommand:()=>null,isVersionQuestion:()=>false,skillRequest:()=>null,activeSkillReport:null,
  assistantName:()=> 'Sophie',recentTarget:()=>null,resumeTarget:()=>null,cleanConversation(){},finishClean(){},
  selected:'',sequence:0,mediaIntent:'',providerReady:Promise.resolve(),providerName:()=>'',statusText(){},
  selectedAI:()=>({permission:'ChatGPT',request:{model:'fixture',cloud:true}}),
  confirmBox:{open:false},desktopJob:null,
  historyRows:()=>JSON.parse(storage.get('sophie-agent-history')||'[]'),
  consent:async kind=>{calls.push(kind);return kind!==deniedConsent;},native:async(cmd,p)=>{calls.push(p.action);return {ok:true,image:'fixture'};},
  busy:on=>box.window.sophiaBusy=on,stopCurrentActivity(){calls.push('stop');box.window.sophiaBusy=false;return true;},
  turn(who,text){if(who==='assistant'){box.rememberMessage(who,text);calls.push(text);}},
  clearScreen(){box.screenImage='';},newReplyStream:()=>null,finishReplyStream:()=>false,
  openFrame:n=>calls.push(n),runJob:async steps=>calls.push(steps[0].target),
  plannedStep:(op,target)=>({op,target}),routeDesktopRequest:()=>null,conversationalIntent:()=>null,
  frameNames:['Calculator','Notes','Timer'],numbers:{two:2,three:3}
});
const run=s=>vm.runInContext(s,box);
run("const historyKey='sophie-agent-history';");
{
  const agent=source('agent'),from=agent.indexOf('function saveRequestDiagnostic('),to=agent.indexOf('function attachLatestMarker(',from);
  run(agent.slice(from,to));
}
const jobs=source('jobs');
run(jobs.slice(jobs.indexOf('function requestBody('),jobs.indexOf('function desktopStep(')));
for(const name of ['memory','screen-items','task-router','requests'])run(source(name));
box.modelCall=async args=>{assert.equal(args.desktopTools,false);calls.push(args.snapshot?'vision':'explanation');return 'The disk is full.';};
async function say(text){
  calls.length=0;question.value=text;let handled=false;
  await submit({target:form,preventDefault(){handled=true;},stopImmediatePropagation(){}});
  assert(handled,text);return calls.slice();
}
(async()=>{
  assert.equal(box.normalizeTaskText('put some music on'),'play some music');
  assert.equal(box.normalizeTaskText('message Ana thje file'),'message Ana thje file');
  assert.deepEqual(await say('Sophie, can u open thje calc?'),['calculator']);
  assert.deepEqual(await say('puase it'),['Media','pause','Paused playback.']);
  assert.deepEqual(await say('go back one track'),['Media','previous','Switched to playback.']);
  assert.match((await say('My PC is acting weird'))[0],/look at your screen/);
  assert.deepEqual(await say('yes, on monitor two'),['Screen snapshot','screen-2','ChatGPT','vision','The disk is full.']);
  let report=box.taskDiagnostic(box.historyRows().at(-1).task);
  assert.equal(report.screenRead,'Captured and reviewed');assert.equal(report.errorFound,'Possible issue reported');assert.equal(report.response,'Completed');
  deniedConsent='Screen snapshot';
  assert.deepEqual(await say('Check my screen for a warning'),['Screen snapshot']);
  report=box.taskDiagnostic(box.historyRows().at(-1).task);assert.equal(report.response,'Cancelled');assert.equal(report.screenRead,'Not started');
  deniedConsent='';
  await say('My laptop is slow');
  assert.match((await say('no thanks'))[0],/paste/);
  assert.deepEqual(await say('Can you see this?'),['Screen snapshot','screen','ChatGPT','vision','The disk is full.']);
  assert.deepEqual(await say('What does that mean?'),['ChatGPT','explanation','The disk is full.']);
  assert.match((await say('Make it smaller'))[0],/zoom/);
  run("working.screenSubject={window:'window:12:34',type:'song'}");
  assert.deepEqual(await say('actually, pause it'),['window:12:34']);
  box.window.sophiaBusy=true;
  box.desktopJob={pauseAfterStep:false};run('working.plan={goal:"open Notes",steps:[{op:"open",target:"Notes",label:"Open Notes"}],next:0,inFlight:true}');
  assert.match((await say('pause task'))[0],/finish and check this step/);assert.equal(box.desktopJob.pauseAfterStep,true);
  box.desktopJob.pauseAfterStep=false;
  assert.match((await say('attends'))[0],/finish and check this step/);assert.equal(box.desktopJob.pauseAfterStep,true);
  run("queuedRequests.push('open notes')");
  assert.deepEqual(await say('never mind'),['stop']);
  assert.equal(run('queuedRequests.length'),0);
  console.log('PASS chat submission, local actions, explanations, clarification, bound follow-ups and cancellation.');
})().catch(err=>{console.error(err);process.exitCode=1;});
