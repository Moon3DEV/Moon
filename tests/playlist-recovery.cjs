const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const original = 'window:70:80';
const opened = 'window:90:91';
const site = 'https://www.youtube.com/';
const playlist = 'Fairy Lofi Playlist';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const row = (key, name, role = 'Hyperlink', automation = 'playlist') => ({
  key, name, role, automation, help: '', box: [35, 100, 145, 75]
});

async function fixture(scenario) {
  const nodes = new Map(), storage = new Map(), replies = [], busy = [], statuses = [], calls = [];
  const element = () => ({dataset: {}, addEventListener(){}, prepend(){}, append(){}, setAttribute(){}, removeAttribute(){}, toggleAttribute(){}});
  const byId = id => { if (!nodes.has(id)) nodes.set(id, element()); return nodes.get(id); };
  const working = {playbook: 'youtube', task: {goal: 'play the fairy playlist', phase: 'routed'}};
  let bound = original, view = 'home', resultsUrl = '', firstList = true, playing = false, lease = false, handoffProbes = 0;
  const tabStrip = Array.from({length: 34}, (_, i) => row(`tab-${i}`, `Other tab ${i + 1}`, 'TabItem', 'tab'));
  const timeout = (fn, ms, ...args) => setTimeout(fn, scenario === 'hard-limit' && ms === 120000 ? 50 : ms, ...args);
  const window = {addEventListener(){}, __TAURI__: {core: {Channel: class {}}}};
  const openedFrames=[];
  const box = {
    AbortController, setTimeout: timeout, clearTimeout, setInterval, clearInterval, URL, console, window, byId,
    document: {createElement: element, createElementNS: (_namespace, _name) => element(), querySelector: element, getElementById: byId},
    localStorage: {getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value)},
    pill: byId('pill'), working, originalTask: 'play the fairy playlist', listening: false, interpretation: null,
    openFrame(name,focus){openedFrames.push({name,focus});box.pill.dataset.mode='open';box.pill.dataset.page=name;},
    busy(on){window.sophiaBusy = on; busy.push(on);}, statusText(text){statuses.push(text);},
    turn(role, text){replies.push({role,text});}, assistantName: () => 'Sophie', providerName: () => 'Fixture',
    isClaude: () => true, provider:{value:'claude'},claudeModel: {value:'fixture'}, consent: async () => true,
    confirmBox: {open:false}, storeWorking(){}, observeMemory(){}, entity(){}, recordAction(){},
    checkpoint(goal, steps, next){working.plan={goal,steps,next,inFlight:false};},
    readMemory: (key, fallback) => JSON.parse(storage.get(key) ?? 'null') ?? fallback,
    rankFacts: () => [], short: (value, size) => String(value ?? '').slice(0, size),
    localClock: () => '18:42', newestSite: '', lastWindow: '', launchTarget: '',
    modelCall: async args => {
      if (args.itemStage === 'inventory') return {items:[]};
      assert.equal(args.itemStage,'choose');
      const content=args.messages[0].content,block=content.split('SCREEN_DATA_UNTRUSTED_BEGIN\n')[1]?.split('\nSCREEN_DATA_UNTRUSTED_END')[0];assert(block,'media evidence must be delimited as untrusted');const {scores}=JSON.parse(block);
      return {id:scores[0]?.id ?? null,confidence:.98,reason:'Matched visible playlist'};
    }
  };
  const title = () => view === 'playlist' ? `${playlist} - YouTube` : view === 'results' ? 'Search results - YouTube' : 'Home - YouTube';
  const url = () => view === 'playlist' ? site+'playlist' : view === 'results' ? resultsUrl : site;
  async function invoke(command, args) {
    calls.push({command,tool:args?.tool,window:bound,narrow:args?.args?.narrow,url:args?.args?.url});
    if(command==='close_tool_frame'){
      if(scenario==='pause'){await sleep(60);vm.runInContext('desktopJob.pauseAfterStep=true',box);}
      return {ok:true};
    }
    if (command === 'controls') return {level:'Trusted',enabled:['Manage windows','Screen snapshot','Claude API','Open apps']};
    if (command === 'guide' || command === 'api_usage') return {};
    if (command === 'halt' || command === 'agent_end') { lease = false; return; }
    if (command === 'agent_begin') { assert.equal(lease,false); lease = true; return 'fixture-lease'; }
    assert.equal(command,'agent_tool');
    assert.equal(lease,true);
    const state = () => ({window:bound,title:title(),url:url(),process:'opera'});
    switch (args.tool) {
      case 'bind': return state();
      case 'browser-context':
        if (!args.args.before) return {windows:[{...state(),foreground:true,matchesSite:true}]};
        if (bound===opened&&++handoffProbes===1) return {window:original,title:'Home - YouTube',url:site,verified:true,foreground:false,status:'bound'};
        return {...state(),verified:true,foreground:true,status:bound===opened?'rebound':'bound',rebound:bound===opened,evidence:bound===opened?'new-window':'current-page'};
      case 'item-list': {
        if (scenario === 'hard-limit' || scenario === 'cancel') return new Promise(() => {});
        if (scenario === 'slow-tree' && firstList) {
          firstList = false;
          const provider = new Promise(resolve => setTimeout(resolve, 10000).unref());
          return Promise.race([provider,sleep(3000).then(()=>{throw Error('The desktop read step timed out.');})]);
        }
        // The helper sends the active page's controls. The 34 tabs are elsewhere in the tree.
        const content = view === 'home' ? (scenario==='missing'?[]:[row('fairy',playlist)]) : view === 'results' ? [] :
          [row('play',playing?'Pause':'Play','Button','transport')];
        return {...state(),rows:content,cached:false,stamp:`${args.args.narrow?'page-n-':'page-'}${view}`,width:600,height:500,
          playback:{position:calls.length,playing,title:playing?playlist:'',muted:false}};
      }
      case 'observe': return {image:'fixture-bound-window',window:bound,title:title(),width:600,height:500};
      case 'item-activate':
        if (args.args.key === 'play') { assert.equal(bound,opened); playing = true; }
        if (args.args.key === 'fairy' && scenario !== 'missing') { view='playlist'; bound=opened; }
        return {};
      case 'navigate': {
        const target=new URL(args.args.url);
        if(target.pathname==='/results'){assert.equal(target.searchParams.get('search_query'),'fairy playlist');resultsUrl=target.href;view='results';}
        else if(target.href===site)view='home';
        else throw Error('Unexpected browser navigation: '+target.href);
        return {};
      }
      default: throw Error('Unexpected fixture tool: '+args.tool);
    }
  }
  box.native = invoke;
  vm.createContext(box);
  for (const file of ['chatgpt','dictation','jobs','context','screen-items','agent']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../ui',file+'.js'),'utf8'),box,{filename:file+'.js'});
  }
  box.rememberTarget(original,'YouTube',true,true);
  if(['choice','empty','preview'].includes(scenario)){
    const seen=[];
    box.runDesktopAgent=async target=>{
      seen.push(target);
      if(scenario==='empty')return;
      return {status:scenario,message:'Fixture result'};
    };
    await box.runJob([{op:'interact',target:original,label:'Play',kind:'Manage windows'},
      {op:'interact',target:opened,label:'Next app',kind:'Manage windows'}]);
    assert.deepEqual(seen,[original]);
    assert.equal(working.task.phase,scenario==='empty'?'failed':'paused');
    if(scenario==='choice'){assert(working.plan.awaitingChoice);assert.equal(working.plan.next,0);}
    if(scenario==='preview')assert.equal(working.plan,null);
    assert(!box.historyRows().some(row=>row.action==='Task complete'));
    return {scenario,phase:working.task.phase};
  }
  if(scenario==='cross-app'||scenario==='unverified-window'){
    const executed=[];
    box.runDesktopAgent=async(target,goal)=>{executed.push([target,goal]);return 'Verified';};
    const launch=async(command,args)=>{
      if(command!=='launch')return invoke(command,args);
      executed.push([args.operation,args.target]);
      if(scenario==='unverified-window')return 'unverified';
      if(args.operation==='browse')vm.runInContext('desktopJob.pauseAfterStep=true',box);
      return original;
    };
    const plan=[{op:'navigate',target:site,kind:'Open apps',label:'Visit YouTube'},
      {op:'interact',target:'active',useOpenedWindow:true,goal:'play the fairy playlist',kind:'Manage windows',label:'Play'},
      {op:'interact',target:'active',useOpenedWindow:true,goal:'click Lyrics',kind:'Manage windows',label:'Lyrics'},
      {op:'focus',target:'Notepad',label:'Focus Notepad',kind:'Manage windows'}];
    await box.runJob(plan,0,launch);
    const navigation=box.historyRows().find(row=>row.action==='Browser navigation');
    assert.ok(navigation?.observation?.elapsedMs>=0,'Navigation time is recorded for both success and failure');
    if(scenario==='unverified-window'){
      assert.equal(working.task.phase,'failed');
      assert.deepEqual(executed,[['browse',site]]);
      assert.equal(working.plan.next,0);
      return {scenario,phase:working.task.phase};
    }
    assert.equal(working.task.phase,'paused',JSON.stringify(replies));
    assert.equal(working.plan.steps[1].target,original);
    assert.equal(working.plan.steps[2].target,original);
    assert.equal(working.plan.steps[3].target,'Notepad');
    await box.runJob(working.plan.steps,working.plan.next,launch);
    assert.deepEqual(executed,[['browse',site],[original,'play the fairy playlist'],[original,'click Lyrics'],['focus','Notepad']]);
    assert.equal(working.task.phase,'complete');
    return {scenario,phase:working.task.phase};
  }
  const started = Date.now();
  const steps=scenario==='pause'?[{op:'close-frame',target:'calculator',label:'Close calculator'},{op:'interact',target:'Opera GX',label:'Play the fairy playlist',kind:'Manage windows'}]:[{op:'interact',target:'Opera GX',label:'Play the fairy playlist',kind:'Manage windows'}];
  const run = box.runJob(steps);
  await sleep(20);
  assert.equal(window.sophiaBusy,true,'The fixture must exercise an in-flight task: '+JSON.stringify(replies));
  if (scenario==='cancel') byId('compact-cancel').onclick();
  await run;
  assert.equal(window.sophiaBusy,false);
  assert.equal(lease,false);
  assert.equal(box.pill.dataset.job,undefined);
  assert(openedFrames.some(frame=>frame.name==='ask'&&frame.focus===false),'Desktop interaction opens the visible working view without stealing focus.');
  assert(calls.some(call=>call.command==='guide'),'Every desktop interaction starts the click-through cursor overlay.');
  const phase = working.task.phase;
  if (scenario === 'pause') {
    assert.equal(phase,'paused','A pause request should stop at the safe boundary after the in-flight step.');
    assert.equal(working.plan.next,1);assert.equal(working.plan.inFlight,false);
    assert.equal(working.task.lastResults[0].step,'Close calculator');
    assert(!calls.some(call=>call.tool==='item-activate'),'The next desktop action must not run while paused.');
    assert.match(replies.at(-1).text,/Paused after Close calculator/);
    await box.runJob(working.plan.steps,working.plan.next);
    assert.equal(working.task.phase,'complete');assert.equal(working.plan,null);
    assert(playing,'Continuing the saved plan should perform and verify the remaining playback step.');
  } else if (scenario === 'slow-tree') {
    assert.equal(phase,'complete');
    assert(statuses.some(text=>text.startsWith('Waiting for YouTube')));
    assert(calls.some(call=>call.tool==='item-list'&&call.narrow===true));
    assert.match(replies.at(-1).text,/Playing.*Fairy Lofi Playlist/);
    assert.equal(box.recentTarget().target,opened);
  } else {
    assert.equal(phase,scenario==='cancel'?'cancelled':'failed');
    if (scenario === 'missing') {
      assert.equal(working.plan.next,0);
      assert.equal(working.task.lastResults?.length||0,0);
      assert(!box.historyRows().some(row=>row.action==='Task complete'));
      const searches=calls.filter(call=>call.tool==='navigate').map(call=>new URL(call.url));
      assert.equal(searches.length,3,'Try filtered results, plain search, then restore the original page for tile fallback.');
      assert.equal(searches[0].searchParams.get('sp'),'EgIQAw==');
      assert.equal(searches[1].searchParams.has('sp'),false);
      assert.equal(searches[2].href,site);
      assert.match(replies.at(-1).text,/captured YouTube page did not yield any identifiable media tiles/);
      assert(!calls.some(call=>['item-activate','click'].includes(call.tool)),'A blank visual inventory never causes a click.');
      assert(calls.some(call=>call.tool==='observe'),'When the visible YouTube tree contains no tiles, the resolver tries the existing bounded screenshot/vision path before reporting no match.');
    } else assert.match(replies.at(-1).text,scenario==='cancel'?/cancelled/:/time limit/);
  }
  const trace = box.historyRows();
  if (scenario === 'slow-tree') {
    assert(trace.some(entry=>entry.action==='Step failed'&&entry.observation.window===original));
    assert(trace.some(entry=>entry.action==='New browser window'&&entry.observation.window===opened));
  }
  if(scenario!=='pause'){
    await box.runJob([{op:'clock',target:'clock',label:'Clock'}]);
    assert.equal(window.sophiaBusy,false);
    assert(replies.some(reply=>reply.text==='18:42'));
  }
  if (scenario === 'slow-tree') {
    box.resetSophia();
    assert.equal(box.recentTarget(),null);
    assert.equal(working.plan,null);
    assert.equal(window.sophiaBusy,false);
  }
  return {scenario, simulatedBrowser:'Opera GX', simulatedOpenTabs:tabStrip.length,waitMs:Date.now()-started,phase,statuses,calls,trace};
}

(async()=>{
  const scenarios = await Promise.all(['slow-tree','missing','hard-limit','cancel','pause','cross-app','unverified-window','choice','empty','preview'].map(fixture));
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({source:'Offline fixture. No live browser data.',scenarios},null,2));
  console.log('PASS slow provider, Opera GX with 34 simulated tabs, new window playback, missing playlist, task timeout, pause/resume, reset and follow-up.');
})().catch(error=>{console.error(error);process.exitCode=1;});
