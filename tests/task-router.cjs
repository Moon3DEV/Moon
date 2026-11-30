const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const box={
 parseStreamingTask:text=>/netflix.*last show/i.test(text)?{app:'netflix',profile:'Moon'}:null,
 matchedPlaybook:text=>/youtube/i.test(text)?{id:'youtube'}:/spotify/i.test(text)?{id:'spotify'}:null,
 routeDesktopRequest:text=>/open (?:the )?browser/i.test(text)?{step:{op:'open',target:'Opera GX'}}:null,
 conversationalIntent:text=>/join roblox/i.test(text)?[{op:'join',target:'Roll Your Heroes'}]:null,
 workflowSteps:text=>/open youtube and then focus notepad/i.test(text)?[{op:'navigate',target:'https://www.youtube.com'},{op:'focus',target:'Notepad'}]:/ and then /i.test(text)?[{op:'open',target:'Notepad'},{op:'close',target:'Notepad'}]:null,
 interpretation:{target_app:'active'},recentTarget:()=>null,working:{playbook:'youtube'},playbookRegistry:[{id:'youtube'}],
 playbookTarget:book=>book.id,escapeRegExp:s=>s,
};vm.createContext(box);vm.runInContext(fs.readFileSync(path.join(__dirname,'../ui/task-router.js'),'utf8'),box);
assert.equal(box.routeTaskRequest('','open Netflix on Moon account and play my last show').kind,'playbook');
const stream=box.routeTaskRequest('','open Netflix on Moon account and play my last show');assert.equal(stream.playbook,'netflix');
const desk=box.routeTaskRequest('open the browser','open the browser');assert.equal(desk.kind,'desktop');
const intent=box.routeTaskRequest('join roblox Roll Your Heroes','join roblox Roll Your Heroes');assert.equal(intent.kind,'intent');
const streamQuery=box.routeTaskRequest('play Fairy Playlist on Spotify','play Fairy Playlist on Spotify');assert.equal(streamQuery.kind,'playbook');assert.equal(streamQuery.playbook,'spotify');
const workflow=box.routeTaskRequest('open notepad and then close it','open notepad and then close it');assert.equal(workflow.kind,'workflow');
const crossApp=box.routeTaskRequest('open youtube and then focus notepad','open YouTube and then focus Notepad');assert.equal(crossApp.kind,'workflow');assert.deepEqual(JSON.parse(JSON.stringify(crossApp.steps)),[{op:'navigate',target:'https://www.youtube.com'},{op:'focus',target:'Notepad'}]);
assert.equal(box.routeTaskRequest('play that','play that').playbook,'youtube');
console.log('PASS understanding output enters one router for streaming, app actions, workflows and follow-ups.');
