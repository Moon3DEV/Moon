'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');

class Node{
  constructor(){this.children=[];this.handlers={};this.dataset={};this.attributes={};this.textContent='';this.value='';this.disabled=false;this.className='';}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(name,value){this.attributes[name]=value;}
  addEventListener(name,fn){this.handlers[name]=fn;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this);}
  scrollIntoView(){}
  fire(name){return this.handlers[name]?.();}
}
const transcript=new Node();
transcript.querySelector=selector=>transcript.children.find(node=>selector===' .media-options'&&node.className==='media-options'||selector==='.media-options'&&node.className==='media-options')||null;
const ids=new Map(),byId=id=>{if(!ids.has(id)){const node=new Node();ids.set(id,node);}return ids.get(id);};
ids.set('transcript',transcript);
const pill=byId('pill');pill.dataset.mode='idle';pill.dataset.page='';
let opened=null,submitted=0,inputEvents=0;
const choices=[
  {title:'Fairy Mix',channel:'John Michael Howell · Mix',duration:'',type:'mix',key:'mix-1'},
  {title:'Fairy · Official Lyrics',channel:'John Michael Howell',duration:'3:13',type:'song',key:'song-2'}
];
// The general ambiguous-result route previously stored kind="item", so this
// production-shaped payload reproduced the hidden chooser bug.
const box={working:{visualChoice:{kind:'item',names:choices.map(item=>item.title),items:choices}},pill,window:{sophiaBusy:false},question:{value:'',oninput(){inputEvents++;}},
  document:{querySelector:selector=>selector==='#transcript'?transcript:null,createElement:()=>new Node()},
  byId,openFrame(name,focus){opened={name,focus};pill.dataset.mode='open';pill.dataset.page=name;},
  statusText(){},setTimeout,console};
byId('chat-form').requestSubmit=()=>{submitted++;};
transcript.querySelector=selector=>transcript.children.find(node=>selector==='.media-options'&&node.className==='media-options')||null;
vm.createContext(box);vm.runInContext(fs.readFileSync(__dirname+'/../ui/media-choices.js','utf8'),box);
box.renderMediaChoices();
assert.deepEqual(opened,{name:'ask',focus:false},'A voice result must open the Ask surface without stealing keyboard focus.');
const list=transcript.children.find(node=>node.className==='media-options');
assert(list,'The choice list must be visible in the expanded transcript.');
assert.equal(list.children.length,2);
assert.equal(list.children[1].children[1].children[0].textContent,'Fairy · Official Lyrics');
list.children[1].fire('click');
assert.equal(box.question.value,'2','Clicking a result submits its visible choice number.');
assert.equal(inputEvents,1);assert.equal(submitted,1);
console.log('PASS music choices open visibly from the compact island and submit the selected item.');
