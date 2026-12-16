'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const root=__dirname+'/../ui/';
const local=new Map();
const rows=[
  {task:'job-7',goal:'Open the browser',action:'Planned open browser',reason:'to start the requested task',method:'UI Automation',result:'Browser window became visible'},
  {task:'job-7',goal:'Open the browser',action:'Planned search',reason:'to locate the named page',method:'keyboard',result:'Search results appeared'},
  {task:'old',action:'Old action',result:'Ignored'},
];
const window={sophiaReliability:null};
const context={window,document:undefined,console,Date,Map,Set,JSON,Math,Promise,setInterval:()=>0,
  localStorage:{getItem:key=>local.get(key)||null,setItem:(key,value)=>local.set(key,value),removeItem:key=>local.delete(key)},
  historyRows:()=>rows,activeHistoryTask:'job-7',targetContext:null,lastOpenedTarget:null,toolBatch:{frames:[]},
  subject:'',awaitingTarget:null,clarifiedTarget:null,lastWindow:'',newestSite:'',
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(root+'reliability.js','utf8'),context);
const helper=window.sophiaReliability;
assert.equal(typeof helper.formatWhyFromRows,'function');
const why=helper.formatWhyFromRows(rows,'Open browser','job-7');
assert.match(why,/Open browser/);assert.match(why,/UI Automation/);assert.match(why,/locate the named page/);assert.doesNotMatch(why,/Old action/);
assert.match(helper.formatWhyFromRows([],''),/do not have a recorded desktop action/);

const events=[
  {kind:'started',title:'Notepad'},
  {kind:'click',element:'Open',role:'Button'},
  {kind:'focus',element:'Document',role:'Edit'},
  {kind:'type',element:'Document',text:'hello'},
  {kind:'type',element:'Password',text:'must never survive filtering'},
  {kind:'type',element:'API key',text:'must never survive filtering'},
  {kind:'ended',reason:'Stopped'},
];
const draft=helper.teachDraftFromEvents('Notepad','Write greeting',events);
assert.equal(draft.steps.length,3);assert.equal(draft.steps[2].text,'hello');
assert(!JSON.stringify(draft).includes('must never survive filtering'));
assert.equal(helper.teachDraftFromEvents('App','Too many',Array.from({length:80},(_,i)=>({kind:'click',element:`Button ${i}`}))).steps.length,60);

context.requestLead=text=>text;vm.runInContext(fs.readFileSync(root+'dictation.js','utf8'),context);
vm.runInContext(fs.readFileSync(root+'memory.js','utf8'),context);
const reply=vm.runInContext("memoryIntent('why did you do that?','why did you do that?').reply",context);
assert.match(reply,/locate the named page/);assert.match(reply,/latest logged steps/);
console.log('Why answers from local action history; Teach drafts filter secret-labeled controls and retain only editable task steps.');
