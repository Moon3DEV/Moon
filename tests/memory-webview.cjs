const fs=require('node:fs'),assert=require('node:assert/strict');
const endpoint='http://127.0.0.1:'+(process.argv[4]||37946)+'/json/list',delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<120;i++){try{if(await fn())return;}catch{}await delay(80);}throw Error('Timed out: '+fn);}
async function main(){
  let tab;await until(async()=>tab=(await (await fetch(endpoint)).json()).find(t=>/tauri.localhost\/?$/.test(t.url)));
  const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const wait=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);wait.get(m.id)?.(m.result);wait.delete(m.id);};
  async function js(expression){const i=++id,p=new Promise(ok=>wait.set(i,ok));ws.send(JSON.stringify({id:i,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));const r=await p;if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
  await until(()=>js("typeof dispatchTaskRoute==='function'&&document.readyState!=='loading'"));
  // The native preferences restore can overwrite a fixture installed too early.
  await js('providerReady.then(()=>true)');
  // Intercept only this isolated test process. All fixtures use synthetic names and screens.
  await js('('+installFixture.toString()+')()');
  const send=async t=>{await js('fx.submit('+JSON.stringify(t)+')');await until(()=>js('!window.sophiaBusy'));};
  const c=n=>js('fx.case='+n);
  const report=()=>js("document.querySelector('#transcript').innerText");
  if(process.argv[2]==='before'){
    await js("fx.reset();preference.value='';preference.onchange()");
    await c(1);
    await send('open YouTube');assert.equal(await js('fx.title'),'Home · YouTube',await report());
    await send('play the first one');assert.equal(await js('fx.title'),'Playing First · YouTube',await report());
    assert.equal(await js('working.screenSubject?.window'),'window:70:80','Confirmed playback must be remembered for "pause it". '+await report());
    await send('pause it');assert.equal(await js('fx.title'),'Paused First · YouTube',await report());
    await send('play the next one');assert.equal(await js('fx.title'),'Playing Second · YouTube',await report());
    assert.equal(await js("fx.events.includes('navigate')"),false,'An already-open YouTube page should not be navigated again.');
    assert.equal(await js('fx.title'),'Playing Second · YouTube',await report());
    assert.deepEqual(await js('fx.bindings'),['window:70:80','window:70:80','window:70:80'],'Playback follow-ups must send the remembered native window handle to the lease.');
    assert.deepEqual(await js('fx.boundWindows'),['window:70:80','window:70:80','window:70:80']);
    assert.equal(await js('fx.records[0].requests.length'),0,'Playing a visible video, pausing and skipping need no AI.');
    await c(2);await send("message Maya I'll be late");await send('actually say 10 minutes');
    assert.deepEqual(await js('working.draft'),{person:'Maya',text:'10 minutes'});assert.equal(await js('fx.records[1].requests.length'),0);
    await c(4);await send('remember that Maya is my sister');await js('working.at=Date.now()-900000');await send("text my sister I'm home");
    assert.deepEqual(await js('working.draft'),{person:'Maya',text:"I'm home"});
    await c(5);await send('remember that Sofia is my sister');await send('text my sister hello');
    assert.match(await report(),/Maya or Sofia/);await send('Sofia');assert.deepEqual(await js('working.draft'),{person:'Sofia',text:'hello'});
    await c(6);await js("working.at=Date.now()-900000;localStorage.setItem(memoryStore,JSON.stringify(working));fx.title='Paused · Local player';fx.events=[]");
    await send('play it');assert.equal(await js('fx.bindings.at(-1)'),'active');assert.equal(await js('fx.title'),'Playing · Local player',await report());
    assert.match(await report(),/Playing · Local player/);
    assert.equal(await js('fx.records[5].requests.length'),2,'The general agent must run and verify the action.');
    const observed=await js('fx.events');assert.deepEqual(observed.slice(0,4),['bind','item-list','observe','chat']);assert(observed.indexOf('control')>observed.indexOf('observe'));
    await c(3);await js("fx.interrupt=true;fx.submit('open YouTube and then focus Notepad')");
    try{await until(()=>js("working.plan?.next===1&&working.plan.inFlight&&fx.focusAttempted"));}
    catch(error){
      const state=await js("JSON.stringify({plan:working.plan,task:working.task,launches:fx.records[2].launches,focusAttempted:!!fx.focusAttempted,busy:window.sophiaBusy,transcript:document.querySelector('#transcript').innerText.slice(-500)})");
      throw Error(error.message+'; observed state: '+state);
    }
    await js('fx.persist()');
    console.log('Playback chain, draft correction, saved relationship, two named matches, idle observation and restart checkpoint passed.');
  }else{
    await c(3);assert.equal(await js('working.plan.next'),1);
    assert.equal(await js("working.plan.steps[1].op"),'focus');
    await send('continue');assert.equal(await js('working.plan'),null,await report());
    assert.deepEqual(await js("fx.records[2].launches"),['browse','focus','focus']);
    assert.equal(await js("recentTarget().label"),'Notepad');
    const records=await js('fx.records');
    assert.equal(records[2].requests.length,0,'Continuing the saved Notepad focus step is a native launch and should not call the model again.');
    // The idle "play it" uses one action and one verification reply because
    // there is no remembered media target. The resumed focus step is case 3.
    assert.deepEqual(records.map(r=>r.requests.length),[0,0,0,0,0,2]);
    fs.writeFileSync(process.argv[3],JSON.stringify(records));
    console.log('Restarted the Windows app and resumed the interrupted focus step without replaying navigation.');
  }
  ws.close();
}
function installFixture(){
  window.fx={case:1,position:0,title:'Home · YouTube',bindings:[],boundWindows:[],events:[],
    records:JSON.parse(localStorage.getItem('fx-memory-records')||'null')||Array.from({length:6},(_,i)=>({test:i+1,turns:[],launches:[],requests:[]})),
    persist(){localStorage.setItem('fx-memory-records',JSON.stringify(this.records));},
    reset(){clearWorking();dialogue={messages:[],summary:[],older:[],count:0};this.records.forEach(r=>{r.turns=[];r.requests=[];r.launches=[];});},
    submit(q){this.records[this.case-1].turns.push(q);question.value=q;question.oninput();byId('chat-form').requestSubmit();},
    controls(){return (this.title.startsWith('Home')?['Play First','Play Second']:this.title.startsWith('Paused')?['Play','Next']:['Pause','Next']).map(name=>({name,role:'Button'}));},
    screenshot(){const c=document.createElement('canvas');c.width=190;c.height=60;const g=c.getContext('2d');g.fillStyle='#16202c';g.fillRect(0,0,190,60);g.fillStyle='white';g.fillText(this.title,8,24);g.fillText(this.controls().map(c=>c.name).join('   '),8,45);return c.toDataURL('image/jpeg',0.55).split(',')[1];}
  };
  consent=async()=>true;agentPermission=async()=>true;agentQuestion=async()=>true;agentDry.checked=false;
  provider.value='claude';claudeModel.value='fixture-vision';openFrame('ask',false);
  const transport=async(cmd,p)=>{
    const row=fx.records[fx.case-1];
    if(cmd==='controls')return {level:'Guarded',enabled:['Manage windows','Screen snapshot','Claude API']};
    if(cmd==='guide'||cmd==='agent_end')return;
    if(cmd==='launch'){
      row.launches.push(p.operation);fx.persist();
      if(p.operation==='browse'){fx.title='Home · YouTube';return 'window:70:80';}
      if(p.operation==='focus'){fx.focusAttempted=true;if(fx.interrupt)await new Promise(()=>{});return 'window:41:42';}
      throw Error('Unexpected fixture launch '+p.operation);
    }
    if(cmd==='agent_begin'){fx.bindings.push(p.target);fx.lastTool=null;return 'fixture-lease';}
    if(cmd==='agent_tool'){
      fx.events.push(p.tool);
      // Bind reports the current address as well as the title. The browser
      // agent uses the URL to decide whether it must navigate to the requested
      // service; omitting it makes an already-open YouTube page look unrelated.
      const view={title:fx.title,url:fx.title.includes('YouTube')?'https://www.youtube.com/':'',window:fx.bindings.at(-1)==='active'?'window:99:90':'window:70:80',process:'fixture',width:190,height:60};
      if(p.tool==='bind'){fx.boundWindows.push(view.window);return view;}
      if(p.tool==='resume')return;
      if(p.tool==='observe')return {...view,controls:fx.controls(),image:fx.screenshot()};
      if(p.tool==='item-list')return {...view,stamp:fx.title,cached:false,rows:fx.controls().map((c,i)=>({...c,key:c.name,box:[i*80,15,70,30],automation:fx.title.startsWith('Home')?'video':'transport',help:''})),playback:{title:fx.title.includes('First')?'First':fx.title.includes('Second')?'Second':'',position:fx.title.startsWith('Playing')?++fx.position:fx.position,playing:fx.title.startsWith('Playing'),muted:false}};
      if(p.tool==='control'||p.tool==='item-activate'){
        const name=p.args.name;if(!fx.controls().some(c=>c.name===name))throw Error('Invisible fixture control');
        fx.lastTool=name;fx.title=({'Play First':'Playing First · YouTube',Pause:'Paused First · YouTube',Next:'Playing Second · YouTube',Play:'Playing · Local player'})[name];return {ok:true};
      }
      // A media-session fallback is valid when the page does not expose one
      // unique accessible transport button. Keep its state transitions in the
      // fixture so follow-up commands test the same observable result.
      if(p.tool==='media'){
        const action=p.args.action;
        if(action==='pause'&&fx.title.startsWith('Playing'))fx.title=fx.title.replace(/^Playing/,'Paused');
        else if(action==='resume'&&fx.title.startsWith('Paused'))fx.title=fx.title.replace(/^Paused/,'Playing');
        else if(action==='next'&&fx.title.startsWith('Paused'))fx.title='Playing Second · YouTube';
        else throw Error('Unexpected fixture media action '+action+' in '+fx.title);
        fx.lastTool=action;return {ok:true};
      }
      throw Error('Unexpected fixture agent tool '+p.tool+' with arguments '+JSON.stringify(p.args));
    }
    if(cmd==='chat'){
      fx.events.push('chat');const {stream,...request}=p;row.requests.push(request);
      if(p.itemStage==='choose'){const content=p.messages.at(-1).content,block=content.split('SCREEN_DATA_UNTRUSTED_BEGIN\n')[1]?.split('\nSCREEN_DATA_UNTRUSTED_END')[0];assert(block,'media evidence must be delimited as untrusted');const data=JSON.parse(block);const first=data.items.find(i=>i.title==='First');return {id:first.id,confidence:.98,reason:'First visible video'};}
      if(!p.snapshot||!p.messages.at(-1).content.includes(fx.title))throw Error('Missing fresh visible evidence');
      const name=/pause/i.test(working.goal)?'Pause':/next/i.test(working.goal)?'Next':/first/i.test(working.goal)?'Play First':'Play';
      const action=fx.lastTool?{tool:'done',arguments:{},expected:fx.title,verified:true,evidence:'Visible title changed to '+fx.title}:
        {tool:'control',arguments:{name},expected:'Updated playback title',verified:false,evidence:''};
      return p.structuredAction?{agent_action:action,raw_reply:JSON.stringify(action),stop_reason:'tool_use'}:JSON.stringify(action);
    }
    throw Error('Unexpected fixture operation '+cmd);
  };
  const run=runJob;runJob=(steps,start=0)=>run(steps,start,transport);
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
