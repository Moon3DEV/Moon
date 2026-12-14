'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const storage=new Map(),window={};
const context={window,document:{querySelector(){return {remove(){}}}},localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  targetContext:null,lastOpenedTarget:null,awaitingTarget:null,subject:'',toolBatch:{id:null,frames:[]},lastWindow:'',newestSite:'',clarifiedTarget:null,setInterval(){},
  requestBody:value=>String(value||''),interpretation:{visible:false,media:false},console};
vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/../ui/memory.js','utf8'),context);
const names=['Moonlit Mix · Lunar Radio','Fairy Jane · The Long Faces','Night Train · Cleo','Soft Rain · Maya','Starlight · Sia'];
const items=names.map((name,index)=>({key:'tile-'+index,title:name.split(' · ')[0],channel:name.split(' · ')[1],row:1,column:index+1,type:'song',box:[index*10,10,8,8]}));
vm.runInContext(`working.visualChoice={kind:'media',names:${JSON.stringify(names)},items:${JSON.stringify(items)},target:'window:opera:1',goal:'play music'};window.choiceResult=memoryIntent('the fifth one','the fifth one');`,context);
const result=window.choiceResult;
assert.equal(result.selection.pick,names[4]);
assert.equal(vm.runInContext('working.screenChoice.title',context),'Starlight');
assert.equal(vm.runInContext('working.screenChoice.key',context),'tile-4');
assert.equal(vm.runInContext('working.visualChoice',context),null);
console.log('Verified “the fifth one” resolves to the fifth visible music tile and preserves its target identity for the cursor click.');
