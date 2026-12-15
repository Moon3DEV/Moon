const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const box={assistantName:()=>'Sophie',frameNames:['Calculator','Music','Notes','Timer','Chess']};vm.createContext(box);
vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../ui/context.js'),'utf8'),box);
const cmd=box.bulkCloseRequest('close everything and but not ChatGPT, Roblox, yourself and my web browser,');
const windows=[['ChatGPT','ChatGPT',false],['RobloxPlayerBeta','Roll Your Heroes',false],['opera','Opera GX',true],['Notepad','Draft',false],['explorer','Downloads',false]].map(([process,title,browser])=>({process,title,browser}));
assert.deepEqual(Array.from(cmd.keep),['ChatGPT','Roblox','yourself','my web browser']);
const preview=box.closePreview(windows,cmd.keep);
assert.deepEqual(Array.from(preview.close,w=>w.title),['Draft','Downloads']);assert.equal(preview.missing.length,0);
assert.deepEqual(Array.from(box.closePreview(windows,['unknown application']).missing),['unknown application']);
assert.equal(box.bulkCloseRequest('close the other tabs'),null);
assert.equal(box.detachedRequest('create a chess tab on my other screen').display,'other');
for(const name of box.frameNames){assert.equal(box.detachedRequest('create a new tab for '+name).frame,name.toLowerCase());}
assert.equal(box.detachedRequest('open Notepad on my other screen'),null);
console.log('Passed window exclusions, unresolved targets and all five tool destinations.');
const words='On that same screen, can you please play the music fairy';
box.rememberTarget('window:70:80','youtube',true,true);
assert.equal(box.followupTarget(words).app,'window:70:80');
box.rememberTarget('window:90:91','Spotify');
vm.runInContext("awaitingTarget={task:'play the music fairy',remaining:[]}",box);
assert.equal(box.resumeTarget('The one that you opened').app,'window:70:80');
box.plannedStep=(op,target)=>({op,target});
const group=box.toolGroupRequest('open every tab you have on my other screen');
assert.deepEqual(Array.from(group.steps,s=>s.target),box.frameNames.map(s=>s.toLowerCase()+'|other'));
for(const s of group.steps)box.rememberTool(s.target.split('|')[0],1);
assert.equal(box.toolGroupRequest('All five tabs, can you close them').closeTools.length,5);
box.rememberTool('music',2);box.rememberTool('chess',2);
assert.deepEqual(Array.from(box.toolGroupRequest('close them').closeTools),['music','chess']);
assert.deepEqual(Array.from(box.toolGroupRequest('close all five tabs').closeTools).sort(),box.frameNames.map(s=>s.toLowerCase()).sort());
assert.equal(box.toolGroupRequest('close all five tabs except chess'),null);
assert.equal(box.toolGroupRequest('close all browser tabs'),null);
box.rememberTarget('window:70:80','youtube',true,true);
assert.equal(box.toolGroupRequest('close them'),null);
console.log('Passed same-window, opened-window, group and scope regressions.');

const netflixBox={byId:()=>({}),localStorage:{getItem:()=>null},segmented(){},aliases:{},frameNames:[]};
vm.createContext(netflixBox);
vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../ui/intent.js'),'utf8'),netflixBox);
for(const text of [
  'hey open netflix for me on moon account and play the last thing he watched',
  'open netflix go on moon account and play the recent serie he watched',
  'open Netflix, go on my Moon account, play the latest series I watched',
  'open Netflix then select profile Moon and resume what I was watching',
  'select the Netflix account Moon then play my last episode'
]){
  assert.equal(netflixBox.netflixContinueRequest(text).toLowerCase(),'moon');
  assert.equal(netflixBox.conversationalIntent(text)[0].op,'interact');
  assert.equal(netflixBox.conversationalIntent(text)[0].target,'Opera GX');
}
for(const text of ['open Netflix','open my mail account and play my last show','open Netflix and play Stranger Things']){
  assert.equal(netflixBox.netflixContinueRequest(text),null);
}
console.log('Verified spoken Netflix profile and Continue Watching requests, including the reported phrasing.');

vm.runInContext("awaitingTarget={task:'find a song',at:Date.now()}",box);
assert.match(box.resumeTarget('yes').error,/Which app/);
assert.match(box.resumeTarget('no').error,/won’t use/);
assert.equal(box.resumeTarget('Discord'),null);
vm.runInContext("awaitingTarget={task:'find a song',at:Date.now()-91000}",box);
assert.equal(box.resumeTarget('Spotify'),null);
vm.runInContext("awaitingTarget={task:'find a song',at:Date.now()}",box);
assert.equal(box.resumeTarget('check my screen'),null);
assert.equal(box.resumeTarget('Spotify'),null);
