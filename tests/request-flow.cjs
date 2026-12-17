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
  saveStep(){},openFrame:n=>calls.push(n),runJob:async steps=>calls.push(steps[0].target),
  plannedStep:(op,target)=>({op,target}),routeDesktopRequest:()=>null,conversationalIntent:()=>null,
  frameNames:['Calculator','Notes','Timer'],numbers:{two:2,three:3}
});
const run=s=>vm.runInContext(s,box);
run("const historyKey='sophie-agent-history';");
{
  const agent=source('agent'),from=agent.indexOf('function saveRequestDiagnostic('),to=agent.indexOf('function attachLatestMarker(',from);
  run(agent.slice(from,to));
  run(agent.slice(agent.indexOf('function requestedDisplayHint('),agent.indexOf('function agentDestination(')));
}
const jobs=source('jobs');
run(jobs.slice(jobs.indexOf('function requestBody('),jobs.indexOf('function desktopStep(')));
for(const name of ['dictation','memory','screen-items','task-router','requests'])run(source(name));
box.modelCall=async args=>{assert.equal(args.desktopTools,false);calls.push(args.snapshot?'vision':'explanation');return 'The disk is full.';};
async function say(text){
  calls.length=0;question.value=text;let handled=false;
  await submit({target:form,preventDefault(){handled=true;},stopImmediatePropagation(){}});
  assert(handled,text);return calls.slice();
}
(async()=>{
  assert.equal(box.normalizeTaskText('put some music on'),'play some music');
  assert.equal(box.normalizeTaskText('message Ana thje file'),'message Ana thje file');
  assert.match((await say('can you open it?'))[0],/Which app or website/);
  assert.match((await say('yes'))[0],/Which app/);
  assert.deepEqual(await say('Notepad'),['Notepad']);
  assert.match((await say('open that'))[0],/Which app/);
  assert.deepEqual(await say('the calculator'),['calculator']);
  await say('open it');
  assert.deepEqual(await say('pause it'),['Media','pause','Paused playback.']);
  assert.equal(run('requestQuestion'),null);
  await say('open it');
  run('requestQuestion.at-=91000');
  assert.equal(run("decideRequest('Notepad','Notepad','Notepad').kind"),'general');
  assert.match((await say('delete it'))[0],/What exactly/);
  assert.match((await say('click that'))[0],/Which button/);
  assert.match((await say('send it'))[0],/to whom/);
  assert.match((await say('it isn’t working'))[0],/What went wrong/);
  assert.match((await say('an error'))[0],/look at your screen/);
  assert.deepEqual(await say('yes on monitor two'),['Screen snapshot','screen-2','ChatGPT','vision','The disk is full.']);
  assert.deepEqual(await say('fix it'),['ChatGPT','explanation','The disk is full.']);
  assert.deepEqual(await say('check again'),['Screen snapshot','screen-2','ChatGPT','vision','The disk is full.']);
  assert.match((await say('Discord is frozen'))[0],/look at your screen/);
  assert.match((await say('no thanks'))[0],/paste/);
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
  assert.deepEqual(await say('Can you see this?'),['Screen snapshot','screen-pointer','ChatGPT','vision','The disk is full.']);
  assert.deepEqual(await say('check again'),['Screen snapshot','screen-pointer','ChatGPT','vision','The disk is full.']);
  assert.deepEqual(await say('What does that mean?'),['ChatGPT','explanation','The disk is full.']);
  assert.match((await say("I'm getting an error on my PC, can you help?"))[0],/look at your screen/);
  const prompts=[],originalCall=box.modelCall;
  box.modelCall=args=>{prompts.push(args.messages[0].content);return originalCall(args);};
  assert.deepEqual(await say('yes, monitor two'),['Screen snapshot','screen-2','ChatGPT','vision','The disk is full.']);
  assert.match(prompts[0],/getting an error on my PC/i);
  assert.deepEqual(await say('How do I fix it?'),['ChatGPT','explanation','The disk is full.']);
  assert.match(prompts[1],/troubleshooting step/);
  assert.deepEqual(await say('is it still there?'),['Screen snapshot','screen-2','ChatGPT','vision','The disk is full.']);
  assert.match(prompts[2],/Previous observation.*disk is full/);
  deniedConsent='Screen snapshot';
  assert.deepEqual(await say('check again'),['Screen snapshot']);
  deniedConsent='';
  assert.equal(run('screenReview'),null);
  const capture=box.native;
  box.native=async()=>({ok:false,image:'stale'});
  const failed=await say('check my screen');
  assert.equal(failed.length,2);
  assert.match(failed[1],/capture the screen/);
  assert.equal(box.screenImage,'');
  assert.equal(prompts.length,3);
  box.native=capture;
  box.modelCall=originalCall;
  assert.match((await say('Make it smaller'))[0],/zoom/);
  run("working.screenSubject={window:'window:12:34',type:'song'}");
  assert.deepEqual(await say('actually, pause it'),['window:12:34']);
  run(`working.visualChoice={kind:'media',names:['Fairy','Jane'],items:[{key:'tile-1',title:'Fairy'},{key:'tile-2',title:'Jane'}],target:'window:12:34',goal:'play music'};
    working.task={goal:'open YouTube then play music then focus Notepad',phase:'paused'};
    working.plan={awaitingChoice:true,next:1,goal:working.task.goal,steps:[{op:'navigate'},{op:'interact',goal:'play music'},{op:'focus',target:'Notepad'}]};`);
  let resumed;
  box.runJob=async(steps,start)=>{resumed={steps,start};};
  await say('the second one');
  assert.equal(resumed.start,1);
  assert.match(resumed.steps[1].goal,/selected visible item: Jane/);
  assert.equal(resumed.steps[2].target,'Notepad');
  run('working.plan=null;working.task=null');
  resumed=null;
  assert.deepEqual(await say('no, the other one'),[]);
  assert.equal(resumed.steps[0].target,'window:12:34');
  assert.match(resumed.steps[0].goal,/selected visible item: Fairy/);
  assert.equal(resumed.steps.length,1,'A correction must not replay the rest of the completed workflow');
  const recall=await say('what was my last request?');
  assert.equal(recall.length,1);
  assert.match(recall[0],/no, the other one/);
  box.recentTarget=()=>({target:'window:12:34',site:true,label:'YouTube'});
  run("working.task={phase:'failed'};working.mediaLookup={phrase:'pool music',window:'window:12:34',at:Date.now()}");
  await say('in the pool');
  assert.equal(resumed.steps[0].target,'window:12:34');
  assert.equal(resumed.steps[0].goal,'play in the pool on this page');
  box.window.sophiaBusy=true;
  box.desktopJob={pauseAfterStep:false};run('working.plan={goal:"open Notes",steps:[{op:"open",target:"Notes",label:"Open Notes"}],next:0,inFlight:true}');
  assert.match((await say('pause task'))[0],/finish and check this step/);assert.equal(box.desktopJob.pauseAfterStep,true);
  box.desktopJob.pauseAfterStep=false;
  assert.match((await say('attends'))[0],/finish and check this step/);assert.equal(box.desktopJob.pauseAfterStep,true);
  run("queuedRequests.push('open notes')");
  assert.deepEqual(await say('never mind'),['stop']);
  assert.equal(run('queuedRequests.length'),0);
  box.window.sophiaBusy=false;
  deniedConsent='Screen snapshot';
  assert.deepEqual(await say('Can you see this?'),['Screen snapshot']);
  deniedConsent='';
  assert.equal(box.pointerRequest('look where I am pointing'),true);
  assert.equal(box.pointerRequest("look where I'm pointing"),true);
  assert.equal(box.pointerRequest('do not look at this'),false);
  const moon=source('moon'),voice=source('conversation');
  box.renderTime=()=>{};box.deadline=0;box.statusText=()=>{};box.window.sophiaBusy=true;
  run(moon.slice(moon.indexOf('let pausedMillis'),moon.indexOf('function renderTime()')));
  run("changeTimer('start',300000)");
  await say('pause the timer');assert.ok(run('pausedMillis>0 && !deadline'));
  await say('resume the timer');assert.ok(run('deadline>Date.now() && !pausedMillis'));
  await say('cancel all timers');assert.ok(run('!deadline && !pausedMillis && !queuedRequests.length'));
  assert.equal(fs.readFileSync(__dirname+'/../ui/index.html','utf8').split('id="stop"').length,2);
  run(voice.slice(voice.indexOf('function normalizeVoice'),voice.indexOf('async function speechPacket')));
  assert.equal(box.normalizeVoice('open your to and play too little too late'),'open YouTube and play too little too late');
  run(voice.slice(voice.indexOf('async function speechPacket'),voice.indexOf('micButton.onclick=')));
  const packets=[];
  Object.assign(box,{listening:true,listenEpoch:3,dialog:{open:false},confirmBox:{open:false},
    delayVoice:async()=>{},native:async(name,args)=>packets.push(args.action)});
  question.value='unfinished draft';
  await box.speechPacket({text:'Can you see this?'},2);
  assert.deepEqual(packets,[]);
  await box.speechPacket({text:'Can you see this?'},3);
  assert.equal(question.value,'unfinished draft');
  assert.deepEqual(packets,['resume']);
  const statuses=[],submitted=[],delays=[];
  question.value='';box.window.sophiaBusy=false;box.statusText=text=>statuses.push(text);
  box.delayVoice=async ms=>delays.push(ms);form.requestSubmit=()=>submitted.push(question.value);
  await box.speechPacket({text:'Open Discord'},3);
  assert.deepEqual(delays,[1000,50,100],'The recognized transcript gets one second to be reviewed before submission');
  assert.match(statuses[0],/^Heard: Open Discord/);
  assert.deepEqual(submitted,['Open Discord']);
  question.value='';submitted.length=0;delays.length=0;statuses.length=0;
  box.delayVoice=async ms=>{delays.push(ms);if(ms===1000)question.value='Open Discord';};
  await box.speechPacket({text:'Play the music Jane'},3);
  assert.deepEqual(submitted,[],'Editing the transcript cancels the automatic action');
  assert.equal(question.value,'Open Discord');
  assert.equal(statuses.at(-1),'Transcript edited. Press Send when ready.');
  question.value='';submitted.length=0;delays.length=0;statuses.length=0;const timerCalls=[];
  box.delayVoice=async ms=>delays.push(ms);box.timerCommand=command=>{timerCalls.push(command);return command==='pause the timer';};
  await box.speechPacket({text:'pause the timer'},3);
  assert.deepEqual(timerCalls,['pause the timer']);assert.deepEqual(submitted,[]);
  assert.deepEqual(delays,[1000,100]);assert.equal(question.value,'','Local voice timer commands clear the review draft after acting.');
  console.log('PASS chat submission, local actions, explanations, clarification, bound follow-ups and cancellation.');
})().catch(err=>{console.error(err);process.exitCode=1;});
