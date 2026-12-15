const assert = require('node:assert/strict');
const {writeFileSync} = require('node:fs');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const endpoint = 'http://127.0.0.1:' + process.argv[2] + '/json/list';

async function until(check) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const result = await check().catch(() => false);
    if (result) return result;
    await delay(100);
  }
  throw Error('Timed out waiting for ' + check);
}

async function connect(page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(resolve => {ws.onopen = resolve;});
  const pending = new Map();
  let id = 0;
  ws.onmessage = event => {
    const reply = JSON.parse(event.data);
    if (!pending.has(reply.id)) return;
    pending.get(reply.id)(reply);
    pending.delete(reply.id);
  };
  async function call(method, params = {}) {
    const request = ++id;
    const result = new Promise(resolve => pending.set(request, resolve));
    ws.send(JSON.stringify({id: request, method, params}));
    const reply = await result;
    if (reply.error) throw Error(JSON.stringify(reply.error));
    return reply.result;
  }
  async function js(expression) {
    const value = await call('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
    if (value.exceptionDetails) throw Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
    return value.result.value;
  }
  return {js, call, ws};
}

async function run() {
  const list = () => fetch(endpoint).then(r => r.json());
  const main = await connect(await until(async () => (await list()).find(t => t.type === 'page' && t.url.includes('tauri.localhost'))));
  await until(() => main.js("typeof restartMusic === 'function' && typeof runDesktopAgent === 'function'"));
  await main.js(`(async()=>{
    await monitorQueue;monitorEpoch++;watching=false;
    await native('monitor_music',{on:false,confirmed:false,updates:new window.__TAURI__.core.Channel()});
    remoteMusic=true;await native('move_island_display',{display:'current',player:true});
  })()`);
  const remote = await connect(await until(async () => (await list()).find(t => t.url.endsWith('/player.html'))));
  const sample = {title:'John Michael Howell & ZVC - Elements [OFFICIAL MUSIC VIDEO]',artist:'JohnMichaelHowell',playing:false,position:37,duration:213,toggle:true,next:true,previous:true};
  const show = track => main.js('showTrack(' + JSON.stringify(track) + ')');
  await show(sample);
  await until(() => remote.js("document.querySelector('h1').title.includes('OFFICIAL')"));
  for (const scale of [1, 1.25, 1.5]) {
    await remote.call('Emulation.setDeviceMetricsOverride',{width:360,height:202,deviceScaleFactor:scale,mobile:false});
    await remote.js('document.fonts.ready.then(()=>true)');
    const layout = await remote.js(`(()=>{
      const el=s=>document.querySelector(s),rect=s=>el(s).getBoundingClientRect(),shell=rect('#remote');
      const center=r=>r.left+r.width/2;
      return {center:Math.abs(center(rect('.play-disc'))-center(shell)),truncated:el('h1').scrollWidth>el('h1').clientWidth,
        ellipsis:getComputedStyle(el('h1')).textOverflow,progress:rect('progress').width,total:el('#total').textContent,
        elapsed:el('#elapsed').textContent,scale:devicePixelRatio,inside:['header','#dismiss','h1','progress','#total','.transport'].every(s=>{const r=rect(s);return r.right<=shell.right&&r.left>=shell.left&&r.bottom<=shell.bottom}),
        noScroll:el('#remote').scrollWidth===el('#remote').clientWidth};
    })()`);
    assert.equal(layout.scale, scale);
    assert.ok(layout.inside && layout.noScroll && layout.truncated && layout.center < 1 && layout.progress > 160,JSON.stringify(layout));
    assert.equal(layout.ellipsis,'ellipsis');assert.equal(layout.total,'3:33');assert.equal(layout.elapsed,'0:37');
    if (scale === 1 && process.argv[3]) {
      const snap = await remote.call('Page.captureScreenshot',{format:'png'});
      writeFileSync(process.argv[3], Buffer.from(snap.data,'base64'));
    }
    console.log('Detached layout passed at ' + scale * 100 + '%');
  }
  await show({...sample,artist:'Artist '.repeat(90),title:'T'.repeat(400),playing:true,rate:2,sampledAt:Date.now()-6000});
  await until(() => remote.js("document.querySelector('progress').value>=49 && document.querySelector('p').clientWidth<document.querySelector('p').scrollWidth"));
  await remote.js("channel.postMessage('ready')");
  await until(() => remote.js("document.querySelector('progress').value>=49"));
  await show({...sample,duration:0,next:false});
  await until(() => remote.js("document.querySelector('[data-action=next]').disabled && getComputedStyle(document.querySelector('.track-time')).visibility==='hidden'"));
  await main.js("window.controlCalls=[];media=async action=>{controlCalls.push(action);return 'Playback request cancelled.'}");
  await remote.js("document.querySelector('[data-action=toggle]').click()");
  await until(() => remote.js("document.querySelector('p').textContent==='Playback request cancelled.'"));
  assert.deepEqual(await main.js('controlCalls'), ['toggle']);
  await show(null);
  await until(() => remote.js("document.querySelector('h1').textContent==='No track playing' && [...buttons].every(b=>b.disabled)"));
  await remote.js("document.querySelector('#dismiss').click()");
  await until(() => main.js('!remoteMusic'));
  remote.ws.close();
  // Cancel before any native observation, input or model call.
  await main.js(`provider.value='claude';claudeModel.value='fixture';agentDry.checked=false;window.fixtureCalls=[];
    window.fixtureTask=runDesktopAgent('Spotify','inspect Spotify',jobId,async cmd=>{
      fixtureCalls.push(cmd);if(cmd==='controls')return {level:'Guarded',enabled:['Manage windows','Screen snapshot','Claude API']};throw Error(cmd);
    }).catch(e=>e.message);void 0`);
  await until(()=>main.js('confirmBox.open'));
  assert.match(await main.js("byId('detail').textContent"),/Spotify.*\n.*Claude/);
  await main.js("byId('deny').click()");
  assert.equal(await main.js('fixtureTask'),'Screen access cancelled.');
  assert.deepEqual(await main.js('fixtureCalls'),['controls']);
  console.log('Verified progress sync, live streams, transport relay, unavailable controls, native close, and Guarded cancellation.');
  main.ws.close();
}

run().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
