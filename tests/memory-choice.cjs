'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const storage=new Map(),window={};
const context={window,document:{querySelector(){return {remove(){}}}},localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  targetContext:null,lastOpenedTarget:null,awaitingTarget:null,subject:'',toolBatch:{id:null,frames:[]},lastWindow:'',newestSite:'',clarifiedTarget:null,setInterval(){},
  requestBody:value=>String(value||''),interpretation:{visible:false,media:false},console};
vm.createContext(context);context.requestLead=text=>text;vm.runInContext(fs.readFileSync(__dirname+'/../ui/dictation.js','utf8'),context);vm.runInContext(fs.readFileSync(__dirname+'/../ui/memory.js','utf8'),context);
const names=['Moonlit Mix · Lunar Radio','Fairy Jane · The Long Faces','Night Train · Cleo','Soft Rain · Maya','Starlight · Sia'];
const items=names.map((name,index)=>({key:'tile-'+index,title:name.split(' · ')[0],channel:name.split(' · ')[1],row:1,column:index+1,type:'song',box:[index*10,10,8,8]}));
context.items=items;
vm.runInContext(`working.visualChoice={kind:'media',names:${JSON.stringify(names)},items:${JSON.stringify(items)},target:'window:opera:1',goal:'play music'};window.choiceResult=memoryIntent('the fifth one','the fifth one');`,context);
const result=window.choiceResult;
assert.equal(result.selection.pick,names[4]);
assert.equal(vm.runInContext('working.screenChoice.title',context),'Starlight');
assert.equal(vm.runInContext('working.screenChoice.key',context),'tile-4');
assert.equal(vm.runInContext('working.visualChoice',context),null);
function offer(count){
  context.pending={kind:'media',names:names.slice(0,count),items:items.slice(0,count),target:'window:opera:1',goal:'play music'};
  vm.runInContext('working.visualChoice=pending;working.screenChoice=null',context);
}
function say(text){return context.memoryIntent(text,text);}
offer(2);
assert.match(say('the other one').reply,/number/);
assert.equal(say('Actually, the second one').selection.pick,names[1]);
vm.runInContext('working.screenChoice=null',context);
const changed=say('No, the other one').selection;
assert.equal(changed.pick,names[0]);
assert.equal(changed.target,'window:opera:1');
offer(5);
assert.equal(say('En fait, le deuxi\u00e8me').selection.pick,names[1]);
assert.match(say('the other one').reply,/number/);
assert.match(say('option 6').reply,/1 to 5/);
assert.equal(say('actually play the fourth one instead').selection.pick,names[3]);
offer(2);
assert.match(say('never mind').reply,/cancelled/);
assert.match(say('no, the other one').reply,/Which result/);
console.log('PASS corrections, ambiguous alternatives, stale choices and cancellation.');

offer(2);
say('first');
assert.equal(say('nope, play the other one please').selection.pick,names[1]);
assert.equal(say('non, l’autre').selection.pick,names[0]);
assert.equal(say('no, the one by The Long Faces').selection.pick,names[1]);
assert.equal(say('I meant Moonlit Mix').selection.pick,names[0]);
assert.equal(say('the 2nd one instead').selection.pick,names[1]);
assert.match(say('show me the choices again').reply,/1\. Moonlit Mix/);
vm.runInContext('recentChoice.at-=91000',context);
assert.match(say('no, the other one').reply,/Which result/);
assert.equal(vm.runInContext('working.visualChoice',context),null);
offer(5);
say('first');
const alternatives=say('no the other one').reply;
assert(!alternatives.includes(names[0]));
assert(alternatives.includes('2. '+names[1]));
assert.equal(say('the third one instead').selection.pick,names[2]);
context.memoryIntent('open notes','open notes',true);
assert.match(say('no the other one').reply,/Which result/);
offer(2);
say('first');
window.sophiaConversationMemory.clear();
assert.match(say('actually the second one').reply,/Which result/);
console.log('PASS title, artist, bilingual corrections, list recall, timeouts, topic changes and clear.');
