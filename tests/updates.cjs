'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ui=name=>fs.readFileSync(path.join(__dirname,'../ui',name),'utf8');
const html=ui('index.html');

function moon(info){
  const fields=new Map(),storage=new Map(),calls=[],toasts=[],windowEvents={};let observer;
  const byId=id=>{
    assert.ok(html.includes('id="'+id+'"'),id);
    if(!fields.has(id)){
      const on={};
      fields.set(id,{value:'',textContent:'',hidden:false,disabled:false,open:false,
        addEventListener(name,fn){on[name]=fn;},click(){return (this.onclick||on.click)();},
        showModal(){this.open=true;},close(){this.open=false;on.close?.();}});
    }
    return fields.get(id);
  };
  const world={
    byId,setTimeout,console,
    pill:{dataset:{mode:'idle'}},
    agentRunning:false,desktopJob:null,pendingJob:null,deadline:0,pausedMillis:0,launchTarget:'',
    consent:async()=>true,toast:(title,detail)=>toasts.push(title+' '+detail),
    document:{querySelector:()=>[...fields.values()].some(f=>f.open)||null},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    navigator:{clipboard:{writeText:async text=>calls.push('copy '+text)}},
    MutationObserver:class{constructor(fn){observer=fn;}observe(){}},
    native:async(cmd,args)=>{
      if(cmd==='moon_version')return info.version;
      if(cmd==='update_status')return {...info};
      if(cmd==='fullscreen_active')return world.fullscreen;
      calls.push(cmd==='update_action'?args.action:cmd+' '+args.target);
    },
    fullscreen:false,
  };
  world.window=world;world.addEventListener=(name,fn)=>windowEvents[name]=fn;
  vm.runInContext(ui('updates.js'),vm.createContext(world));
  const settle=()=>new Promise(done=>setTimeout(done,5));
  return {world,byId,calls,toasts,storage,settle,
    async change(next){Object.assign(info,next);windowEvents['moon-update']();await settle();},
    async open(){world.pill.dataset.mode='open';observer();await settle();}};
}
const base={version:'0.45.100',configured:true,installed:true,connected:false,previous:null,phase:'idle',code:'',latest:'',percent:0,message:'',error:false};
const ready={connected:true,phase:'ready',latest:'0.45.101',message:'Moon 0.45.101 is ready to install.'};

(async()=>{
  // Until the GitHub App exists, and in copies setup did not install, the old button keeps working.
  for(const off of [{configured:false},{installed:false}]){
    const m=moon({...base,...off});await m.settle();
    assert.equal(m.byId('check-updates').textContent,'Check for updates');
    await m.byId('check-updates').click();
    assert.deepEqual(m.calls,['launch https://github.com/Moon3DEV/Moon/releases/latest']);
    assert.ok(m.byId('update-undo').hidden&&m.byId('update-disconnect').hidden&&m.byId('update-copy').hidden);
  }

  // Signing in shows the code and can be cancelled.
  let m=moon({...base});await m.settle();
  assert.equal(m.byId('check-updates').textContent,'Connect GitHub');
  await m.byId('check-updates').click();
  await m.change({phase:'signin',code:'WDJB-MJHT',message:'Enter this code.'});
  assert.match(m.byId('update-status').textContent,/WDJB-MJHT/);
  assert.ok(m.byId('check-updates').disabled&&!m.byId('update-cancel').hidden);
  await m.byId('update-copy').click();await m.byId('update-cancel').click();
  assert.deepEqual(m.calls,['connect','copy WDJB-MJHT','cancel']);
  await m.change({connected:true,phase:'downloading',code:'',percent:42,message:'Downloading Moon 0.45.101…'});
  assert.match(m.byId('update-status').textContent,/42%/);
  assert.ok(m.byId('update-copy').hidden&&m.byId('update-disconnect').hidden);

  // Closed: one short message. Opened: one question. Later is remembered for that version only.
  await m.change(ready);await m.change(ready);
  assert.equal(m.toasts.length,1);
  assert.equal(m.byId('update-notice').open,false);
  await m.open();
  assert.ok(m.byId('update-notice').open);
  m.byId('update-later').click();
  await m.open();
  assert.equal(m.byId('update-notice').open,false);
  assert.equal(m.byId('check-updates').textContent,'Restart now');
  assert.ok(!m.calls.includes('install'),'Nothing installs without a click');
  await m.change({latest:'0.45.102'});
  assert.ok(m.byId('update-notice').open);
  await m.byId('update-now').click();
  assert.equal(m.calls.filter(c=>c==='install').length,1);

  // Never during a game, a task, a timer or while typing.
  m=moon({...base});m.world.fullscreen=true;await m.settle();await m.change(ready);
  assert.equal(m.toasts.length,0);
  for(const [key,value] of [['sophiaBusy',true],['agentRunning',true],['desktopJob',{}],['pendingJob',{}],['deadline',5],['pausedMillis',5]]){
    m=moon({...base,...ready});await m.settle();
    m.world[key]=value;await m.open();
    assert.equal(m.byId('update-notice').open,false,key);
    await m.byId('check-updates').click();
    assert.deepEqual(m.calls,[],key);
  }
  m=moon({...base,...ready});await m.settle();m.byId('question').value='half a message';await m.open();
  assert.equal(m.byId('update-notice').open,false);
  // A task that starts while the question is open also blocks the restart.
  m=moon({...base,...ready});await m.settle();await m.open();m.world.agentRunning=true;
  await m.byId('update-now').click();
  assert.deepEqual(m.calls,[]);assert.match(m.byId('update-detail').textContent,/working on a task/);

  // Going back asks first.
  m=moon({...base,connected:true,previous:'0.45.99'});await m.settle();
  assert.equal(m.byId('update-undo').textContent,'Go back to 0.45.99');
  m.byId('update-undo').click();assert.deepEqual(m.calls,[]);
  await m.byId('update-now').click();
  await m.byId('update-disconnect').click();
  assert.deepEqual(m.calls,['undo','disconnect']);
  assert.equal(m.storage.has('moon-update-later'),false);
  console.log('PASS update panel: sign-in code, one prompt per version, blocked restarts, going back and the manual fallback.');
})().catch(err=>{console.error(err);process.exitCode=1;});
