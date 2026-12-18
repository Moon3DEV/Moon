'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={window:{addEventListener(){}},document:{body:{dataset:{},toggleAttribute(){}},getElementById(){return null;},addEventListener(){}},localStorage:{getItem(){return null;},setItem(){}},matchMedia(){return {matches:false,addEventListener(){}}}};vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/../ui/motion.js','utf8'),context);
const api=context.window.sophiaAppearanceTools;
assert.equal(api.motionLevel('full',false),'full');
assert.equal(api.motionLevel('full',true),'reduced','system accessibility preference wins over Full');
assert.equal(api.motionLevel('reduced',false),'reduced');
assert.equal(api.motionLevel('off',false),'off');
assert.equal(api.motionLevel('invalid',false),'full');
assert.deepEqual(JSON.parse(JSON.stringify(['blue','violet','teal'].map(api.theme))),['blue','violet','teal']);
assert.equal(api.theme('invalid'),'blue');
for(const state of ['idle','listening','thinking','working','needs-me','error','replying'])assert(api.states.includes(state));
const source=fs.readFileSync(__dirname+'/../ui/moon.css','utf8');
assert.match(source,/#sophia-core\[data-state=listening\]/);
assert.match(source,/#sophia-core\[data-state=working\]/);
assert.match(source,/#sophia-core\[data-state=needs-me\]/);
assert.match(source,/data-motion-level=off/);
const markup=fs.readFileSync(__dirname+'/../ui/index.html','utf8');
const askPanel=/<section role="tabpanel" id="p-ask"[\s\S]*?<\/section>/.exec(markup)?.[0]||'';
assert(!askPanel.includes('screen-share-controls'),'the empty screen-watch strip must not appear in the main assistant view');
assert.match(markup,/<h2>Voice and screen<\/h2>[\s\S]{0,400}id="screen-share-controls"/,'screen watching remains available in settings');
// Sophie's face: which expression shows, for how long, and headphones on top of any of them.
{
  const face={};vm.createContext(face);const code=fs.readFileSync(__dirname+'/../ui/moon-face.js','utf8');vm.runInContext(code,face);
  let time=0,timers=[],last;const seen=[];
  const tick=ms=>{const end=time+ms;for(;;){const due=timers.filter(t=>t.at<=end).sort((a,b)=>a.at-b.at)[0];if(!due)break;timers=timers.filter(t=>t!==due);time=due.at;due.run();}time=end;};
  const sophie=face.sophieFaceState(value=>{last=value;seen.push(value.face);},{now:()=>time,later:(run,ms)=>{const t={run,at:time+ms};timers.push(t);return t;},cancel:t=>{timers=timers.filter(x=>x!==t);}});
  const shows=(mood,music=false)=>assert.deepEqual({...last},{face:mood,music});
  sophie.set({mood:'idle',music:false});shows('idle');
  sophie.set({music:true});shows('idle',true);
  sophie.set({mood:'listening'});shows('listening',true);
  sophie.set({music:false});shows('listening');
  sophie.set({mood:'working'});sophie.set({mood:'happy'});sophie.set({mood:'replying'});shows('happy');
  sophie.set({mood:'idle'});shows('happy');tick(2000);shows('idle');
  sophie.set({mood:'working'});sophie.set({mood:'idle'});shows('idle');
  sophie.set({mood:'error'});sophie.set({mood:'listening'});shows('error');tick(2000);shows('listening');
  sophie.set({mood:'error'});sophie.set({mood:'thinking'});shows('thinking');tick(5000);shows('thinking');
  sophie.set({mood:'idle'});tick(179000);shows('idle');tick(2000);shows('sleepy');
  sophie.wake();shows('idle');tick(181000);shows('sleepy');
  sophie.set({mood:'needs-me'});shows('needs-me');
  sophie.set({mood:'idle',music:true});tick(200000);shows('idle',true);
  sophie.set({mood:'made up'});shows('idle',true);
  for(const mood of api.states)if(mood!=='idle')assert(code.includes(`'${mood}'`)&&new RegExp('data-for="[^"]*\\b'+mood+'\\b').test(code),mood+' needs its own face');
  // A finished task is the only thing that makes her happy, so a failed or stopped one never does.
  const jobs=fs.readFileSync(__dirname+'/../ui/jobs.js','utf8');
  assert.equal(jobs.split("mood:'happy'").length,2);assert.match(jobs,/mood:'happy'\}\);\s*traceDesktopTask\(id,'Task complete'/);
}
// Settings sets its own dark panel colours, so light mode must replace them there, or text turns white on white.
{
  const visual=fs.readFileSync(require('node:path').join(__dirname,'../ui/moon-visual.css'),'utf8');
  const settings=/body\[data-moonlight\] #pill > #settings\[open\] \{([^}]*)\}/.exec(visual);
  assert.ok(settings,'light mode overrides the Settings panel colours');
  for(const name of ['--panel-ink','--panel-muted','--panel-well','--panel-item'])assert.match(settings[1],new RegExp(name+':'),name);
  assert.match(visual,/body\[data-moonlight\] #pill #settings :is\(#agent-cursor-settings,#alert-settings\) \{background:var\(--raised\);\}/);
}
console.log('Appearance motion levels, themes, accessible core states and reduced-motion CSS passed.');
