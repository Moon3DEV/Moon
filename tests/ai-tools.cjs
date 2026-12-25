'use strict';
// Moon's own tools, used by the AI. The AI's reply is made up here. The page, its checks and its step runner are real.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {openPage}=require('./phrase-page.cjs');
const plan=(...steps)=>({steps:steps.map(([operation,target])=>({operation,target}))});

async function ask(words,reply,options){
  const page=await openPage({realJobs:true,...options});
  const {box}=page,used=[];
  box.modelCall=async()=>typeof reply==='function'?reply(box):reply;
  for(const name of ['changeTimer','addSessionNote','addReminder','openLocalGame']){
    const real=box[name];box[name]=(...args)=>{used.push([name,...args]);return name==='openLocalGame'?undefined:real(...args);};
  }
  const rows=await page.say(words);
  return {page,box,used,rows,said:rows.filter(r=>r[0]==='says').map(r=>r[1]),acted:rows.filter(r=>['media','launch'].includes(r[0]))};
}

(async()=>{
  // Timer
  let run=await ask('my tea needs about five minutes',plan(['timer','5']));
  assert.deepEqual(run.used,[['changeTimer','start',300000]]);
  assert.deepEqual(run.said,['Timer set for 5 minutes.']);
  run=await ask('could you give me ninety seconds on the clock',plan(['timer','1.5']));
  assert.deepEqual(run.used,[['changeTimer','start',90000]]);

  // Notes and reminders
  run=await ask('jot down that I need milk',plan(['note','buy milk']));
  assert.deepEqual(run.used,[['addSessionNote','buy milk']]);
  assert.deepEqual(run.said,['Note added: buy milk']);
  const before=Date.now();
  run=await ask('remind me in 10 minutes to call mom',plan(['reminder','+10|call mom']));
  assert.equal(run.used[0][0],'addReminder');assert.equal(run.used[0][2],'call mom');
  assert.ok(run.used[0][1]>=before+600000&&run.used[0][1]<=Date.now()+600000);
  const next=new Date().getFullYear()+1;
  run=await ask('remind me on new year at noon to call Sam',plan(['reminder',next+'-01-01T12:00|call Sam']));
  assert.equal(run.used[0][1],new Date(next,0,1,12).getTime());

  // A reminder that is due shows, with the settings a new user has, and only once.
  assert.deepEqual([...Object.entries(run.box.sophiaAlertTools.alertDefaults().enabled)].filter(e=>e[1]).map(e=>e[0]),['timer','reminder']);
  run=await ask('remind me in a moment to stretch',plan(['reminder','+0.0005|stretch']));
  const shown=[];run.box.toast=(...words)=>shown.push(words);
  await new Promise(resolve=>setTimeout(resolve,60));
  assert.deepEqual(run.page.tick().filter(r=>r[0]==='says'),[['says','Reminder: stretch']]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(shown,[['Reminder','stretch','reminder']]);
  assert.deepEqual(run.page.tick().filter(r=>r[0]==='says'),[]);
  // The AI has no tools while it reads a document or the screen, so it is not asked for a reminder then.
  for(const state of ["conversationPdf={name:'a.pdf',text:'x'}",'window.sophiaScreenShare={active:()=>true}']){
    const page=await openPage();page.run(state);
    const rows=await page.say('remind me in 10 minutes to call mom');
    assert.ok(!rows.some(r=>r[0]==='ai'),state);assert.match(rows.at(-1)[1],/^Try “remind me/);
  }

  // Volume and games
  run=await ask('I would like the volume somewhere around half',plan(['media','volume-set-50']));
  assert.deepEqual(run.acted,[['media','volume-set-50']]);
  run=await ask('I fancy a bit of snake',plan(['game','snake']));
  assert.deepEqual(run.used,[['openLocalGame','snake']]);

  // Small differences in how a model writes it. Other units are refused, never read as minutes.
  run=await ask('my tea needs about five minutes',plan(['timer','5 Minutes'],['game','Snake'],['media','Pause ']));
  assert.deepEqual([run.used,run.acted],[[['changeTimer','start',300000],['openLocalGame','snake']],[['media','pause']]]);

  // Several at once, in order
  run=await ask('timer 5 min and note it down',plan(['timer','5'],['note','pasta']));
  assert.deepEqual(run.used.map(u=>u[0]),['changeTimer','addSessionNote']);

  // Permissions: the volume needs Media, whoever asks.
  // Settings are read again at the step, so a change after the AI replied counts too.
  for(const change of [{level:'Lockdown'},{enabled:['Groq API']}]){
    const policy={};
    run=await ask('I would like the volume somewhere around half',()=>{Object.assign(policy,change);return plan(['media','volume-set-50']);},{policy});
    assert.deepEqual(run.acted,[],JSON.stringify(change));assert.match(run.said.at(-1),/enable Media/);
  }
  run=await ask('I would like the volume somewhere around half',plan(['note','a'],['media','volume-set-50']),{policy:{enabled:['Groq API']}});
  assert.deepEqual([run.acted,run.used],[[],[]],'nothing runs when one step is not allowed');
  assert.match(run.said.at(-1),/enable Media/);
  // Guarded asks first. Saying no stops everything.
  let asked=[];
  const guarded=await openPage({realJobs:true});
  guarded.box.modelCall=async()=>plan(['media','volume-set-50']);
  guarded.box.consent=async kind=>{asked.push(kind);return kind!=='Media';};
  assert.ok(!(await guarded.say('I would like the volume somewhere around half')).some(r=>r[0]==='media'));
  assert.deepEqual(asked,['Groq API','Media']);
  // The instant wordings ask the same, without the AI.
  for(const words of ['volume at half','mute','stop the music']){
    asked=[];assert.ok(!(await guarded.say(words)).some(r=>r[0]==='media'),words);assert.deepEqual(asked,['Media'],words);
  }

  // A message is only ever a draft. Nothing is opened or sent until the user says yes.
  run=await ask("tell Ana I'm late",plan(['message',"Ana|I'm late"]));
  assert.deepEqual([run.acted,run.said.length],[[],1]);
  assert.match(run.said[0],/^Discord draft for Ana · “I'm late”\. Should I send it\?/);
  const jobs=[];run.box.runJob=async steps=>{jobs.push([run.box.takeDictationApproval("Send a message to Ana in Discord saying I'm late")?.text,...steps.map(s=>[s.op,s.target])]);};
  run.box.modelCall=async()=>{throw Error('the AI has no say in sending');};
  await run.page.say('yes');
  assert.deepEqual(jobs,[["I'm late",['interact','Discord']]]);
  run=await ask("tell Ana I'm late",plan(['message',"Ana|I'm late"]));
  run.box.runJob=async()=>assert.fail('sent after no');
  assert.match((await run.page.say('no')).at(-1)[1],/Nothing was sent/);
  // A name the user never said is not used.
  run=await ask("tell her I'm late",plan(['message',"Bob|I'm late"]));
  assert.deepEqual([run.acted,run.said],[[],['Who should receive “I\'m late”?']]);

  // Bad plans are refused whole, before the first step.
  for(const bad of [['timer','0'],['timer','1441'],['timer','soon'],['timer','1e3'],['timer','90 seconds'],['reminder','+0|x'],['reminder','2020-01-01T09:00|x'],
    ['reminder',next+'-02-31T09:00|x'],['reminder','tomorrow|x'],['reminder','+10'],['media','volume-set-101'],['media','volume-set--1'],
    ['message','Ana'],['message','Ana| '],['game','doom']]){
    run=await ask('my tea needs about five minutes',plan(['note','first'],bad));
    assert.deepEqual([run.used,run.acted,run.said.length],[[],[],1],bad.join(' '));
  }
  run=await ask("tell Ana I'm late",plan(['message','Ana|hi'],['message','Ana|bye']));
  assert.deepEqual([run.acted,run.said],[[],['I can prepare one message at a time. Which one first?']]);

  // The AI is told about, the installed app accepts, and the page carries out the same operations.
  const rust=fs.readFileSync(path.join(__dirname,'../src-tauri/src/desktop_plan.rs'),'utf8');
  const told=JSON.parse(/"operation":\{"type":"string","enum":(\[[^\]]+\])/.exec(rust)[1]);
  const accepted=[.../s\["operation"\]\.as_str\(\),Some\(([^)]+)\)/.exec(rust)[1].matchAll(/"([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(told,accepted);
  const sample={frame:'notes',media:'next','close-frame':'notes','read-page':'https://example.com',navigate:'https://example.com',timer:'5',reminder:'+5|x',message:'Ana|hi',game:'wordle'};
  const {box}=await openPage();box.rememberTool('notes',1);
  for(const operation of told)assert.ok(box.plannedStep(operation,sample[operation]||'Notepad').op,operation);
  console.log('PASS the AI uses Moon\'s own tools, with every permission and send check.');
})().catch(error=>{console.error(error);process.exitCode=1;});
