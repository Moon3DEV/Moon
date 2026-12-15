'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const [, , port, output, option] = process.argv;
const recordOnly = option === '--record-only';
const scales = [1, 1.25, 1.5];
const viewport = {width: 720, height: 560};
const cycles = 50;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function findPage() {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/json/list', {
        signal: AbortSignal.timeout(1_000),
      });
      const page = (await response.json()).find(t => {
        if (t.type !== 'page') return false;
        const url = new URL(t.url);
        return url.hostname === 'tauri.localhost' && ['/', '/index.html'].includes(url.pathname);
      });
      if (page) return page;
    } catch {}
    await pause(100);
  }
  throw Error('Could not find the Moon WebView.');
}

async function connect() {
  const page = await findPage();
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let nextId = 0;
  const pending = new Map();
  socket.onmessage = ({data}) => {
    const response = JSON.parse(data);
    pending.get(response.id)?.(response);
    pending.delete(response.id);
  };
  async function call(method, params = {}) {
    const id = ++nextId;
    let timer;
    try {
      const response = await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(Error('Timed out waiting for ' + method)), 10_000);
        pending.set(id, resolve);
        socket.send(JSON.stringify({id, method, params}));
      });
      if (response.error) throw Error(response.error.message);
      return response.result;
    } finally {
      clearTimeout(timer);
      pending.delete(id);
    }
  }
  async function evaluate(expression) {
    const reply = await call('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    return reply.result.value;
  }
  return {call, evaluate, socket};
}

// Runs in WebView2 so the browser decodes its own PNG without dependencies.
async function findOutsidePixels(encoded, geometry, expectedWidth, expectedHeight) {
  const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], {type: 'image/png'}));
  const {width, height} = bitmap;
  if (width !== expectedWidth || height !== expectedHeight) {
    bitmap.close();
    throw Error(`Unexpected capture size ${width} × ${height} (wanted ${expectedWidth} × ${expectedHeight}).`);
  }
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const bounds = geometry.map(({left, top, right, bottom, radius}) => ({
    left: left * devicePixelRatio,
    top: top * devicePixelRatio,
    right: right * devicePixelRatio,
    bottom: bottom * devicePixelRatio,
    radius: radius * devicePixelRatio,
  }));
  const middle = bounds[0];
  const middleX = Math.floor((middle.left + middle.right) / 2);
  const middleY = Math.floor((middle.top + middle.bottom) / 2);
  if (!rgba[(middleY * width + middleX) * 4 + 3]) throw Error('The island itself was transparent in the PNG capture.');

  let count = 0;
  let first = null;
  for (let y = 0; y < height; y++) {
    const spans = [];
    for (const {left, top, right, bottom, radius} of bounds) {
      if (y + 1 <= top || y >= bottom) continue;
      // Include pixels whose area overlaps the curve. A partially covered edge
      // pixel belongs to the silhouette even when its center is outside it.
      const distance = Math.max(top + radius - (y + 1), y - (bottom - radius), 0);
      const inset = radius - Math.sqrt(Math.max(0, radius ** 2 - distance ** 2));
      spans.push([Math.floor(left + inset), Math.ceil(right - inset)]);
    }
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      if (!rgba[index + 3] || spans.some(([start, end]) => x >= start && x < end)) continue;
      count++;
      first ??= {x, y, rgba: Array.from(rgba.subarray(index, index + 4))};
    }
  }
  return {count, first};
}

function installFixture() {
  const tick = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const bounds = element => {
    const {left, top, right, bottom, width, height} = element.getBoundingClientRect();
    const radius = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius), width / 2, height / 2);
    return {left, top, right, bottom, width, height, radius};
  };
  const region = () => [pill, ...document.querySelectorAll('dialog[open]')].map(bounds);
  let paused = [];
  window.edgeFixture = {
    tick,
    region,
    nativeRegion: () => bounds(byId('pill-surface') || pill),
    async sample(open, fraction) {
      // Complete the prior sample before starting in the opposite direction.
      for (const animation of paused) animation.finish();
      getComputedStyle(pill).width;
      if (open) openFrame('ask', false);
      else mode('idle');
      getComputedStyle(pill).width;
      paused = pill.getAnimations().filter(animation => {
        const {endTime, iterations} = animation.effect.getComputedTiming();
        const property = animation.transitionProperty;
        return iterations === 1 && endTime > 1 && Number.isFinite(endTime) &&
          (['width', 'height', 'border-radius'].includes(property) || property?.startsWith('--pill-'));
      });
      if (!paused.length) throw Error('No island geometry transition was active.');
      for (const animation of paused) animation.pause();
      await Promise.all(paused.map(animation => animation.ready));
      for (const animation of paused) {
        const {delay, duration} = animation.effect.getComputedTiming();
        animation.currentTime = delay + fraction * duration;
      }
      await tick();
      return region();
    },
    async settle() {
      for (const animation of paused) animation.finish();
      paused = [];
      await tick();
      return region();
    },
  };
}

async function main() {
  assert.ok(/^\d+$/.test(port || '') && output && (!option || recordOnly),
    'Usage: node tests/island-edges-webview.cjs <port> <capture-directory> [--record-only]');
  fs.mkdirSync(output, {recursive: true});
  const failures = [];
  let captured = 0;
  let leakFrames = 0;
  const {call, evaluate, socket} = await connect();
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100 && !ready; attempt++) {
      ready = await evaluate("typeof openFrame === 'function' && typeof safetyButton !== 'undefined' && document.readyState === 'complete'");
      if (!ready) await pause(100);
    }
    assert.ok(ready, 'Moon did not finish starting.');
    await evaluate('document.fonts.ready.then(()=>true)');
    await evaluate(`(${installFixture})()`);
    await call('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'no-preference'}]});
    await evaluate("localStorage.setItem('sophia-motion-level','full'); applyAppearance(); mode('idle'); edgeFixture.tick()");

    async function capture(label, geometry, scale, keep = false) {
      const {data} = await call('Page.captureScreenshot', {format: 'png', fromSurface: true});
      let result;
      try {
        result = await evaluate(`(${findOutsidePixels})(${JSON.stringify(data)}, ${JSON.stringify(geometry)}, ${viewport.width * scale}, ${viewport.height * scale})`);
      } catch (error) {
        fs.writeFileSync(path.join(output, label + '.png'), Buffer.from(data, 'base64'));
        throw error;
      }
      captured++;
      if (result.count) leakFrames++;
      const group = label.split('-').slice(0, 2).join('-');
      if (result.count && !failures.some(failure => failure.group === group)) {
        failures.push({group, label, ...result, geometry});
        keep = true;
      }
      if (keep) fs.writeFileSync(path.join(output, label + '.png'), Buffer.from(data, 'base64'));
      return result;
    }

    for (const scale of scales) {
      const dpi = String(scale * 100);
      await call('Emulation.setDeviceMetricsOverride', {...viewport, deviceScaleFactor: scale, mobile: false});
      await evaluate("window.dispatchEvent(new Event('moon-scale')); edgeFixture.tick()");
      await capture(dpi + '-compact', await evaluate('edgeFixture.region()'), scale, true);
      // Test a real pointer path before the animation fixture opens the panel by code.
      const {x,y,target} = await evaluate(`(() => {
        const r = pill.getBoundingClientRect();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        return {x, y, target:document.elementFromPoint(x,y)?.closest('button')?.id};
      })()`);
      assert.equal(target, 'compact', dpi + '% startup capsule must receive clicks');
      const pointer = (type, options = {}) => call('Input.dispatchMouseEvent', {type,x,y,...options});
      await pointer('mouseMoved');
      await pointer('mousePressed', {button:'left', buttons:1, clickCount:1});
      await pointer('mouseReleased', {button:'left', clickCount:1});
      await pause(450);
      assert.equal(await evaluate("pill.dataset.mode === 'open' && document.activeElement === byId('question')"),
        true, dpi + '% clicking the capsule should focus the message field');
      await call('Input.dispatchKeyEvent', {type:'keyDown', key:'Escape', code:'Escape'});
      await call('Input.dispatchKeyEvent', {type:'keyUp', key:'Escape', code:'Escape'});
      await pause(650);
      assert.equal(await evaluate('pill.dataset.mode'), 'idle', 'Esc should stay collapsed under the pointer');
      await pointer('mouseMoved', {x:5,y:5});
      await pointer('mouseMoved');
      await pause(700);
      assert.equal(await evaluate('pill.dataset.preview'), 'ready', 'Hover should show the quiet preview');
      await capture(dpi + '-preview', await evaluate('edgeFixture.region()'), scale, true);
      assert.ok(await evaluate('pill.getBoundingClientRect().width <= 305'), 'Hover must stay compact');
      await pointer('mouseMoved', {x:5,y:5});
      await pause(850);
      assert.equal(await evaluate('pill.dataset.mode'), 'idle', 'Leaving the preview should collapse it');
      // Synthetic ready notification, without starting the real microphone.
      await evaluate(`(() => {
        openFrame('ask');
        question.value = 'Keep this typed draft';
        indicate(true);
        return speechPacket({ready:true}, listenEpoch);
      })()`);
      assert.equal(await evaluate(`question.value === 'Keep this typed draft' &&
        !expandedFrame.inert && !pill.hasAttribute('data-preview') &&
        question.getClientRects().length > 0`), true, 'Mic readiness must preserve the composer and draft');
      await evaluate("indicate(false);question.value='';statusText('')");
      // Start from a settled frame with the pointer outside. A resize or hover
      // during entry would otherwise mask a missing background or stale region.
      await pause(450);
      await evaluate("byId('chatgpt-notice').showModal()");
      await pause(450);
      const notice = await evaluate(`(() => {
        const el = byId('chatgpt-notice'), r = el.getBoundingClientRect();
        const button = byId('chatgpt-accept'), b = button.getBoundingClientRect();
        const bounds = [r.left,r.top,r.right,r.bottom].map(v=>Math.round(v*devicePixelRatio));
        return {
          painted: Boolean(el.querySelector('.surface-fill')?.getAttribute('d')),
          aligned: JSON.parse(lastShape.slice(0,lastShape.lastIndexOf(':'))).some(
            row => bounds.every((value,i) => Math.abs(row[i]-value)<=1)),
          clickable: document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===button
        };
      })()`);
      assert.deepEqual(notice, {painted:true, aligned:true, clickable:true}, dpi + '% account notice');
      await evaluate("byId('chatgpt-notice').close();mode('idle')");
      await pause(450);

      for (let i = 0; i < cycles; i++) {
        // Sweep throughout the motion instead of always cropping at its midpoint.
        const fraction = .04 + .92 * i / (cycles - 1);
        await capture(dpi + '-open-' + (i + 1), await evaluate(`edgeFixture.sample(true,${fraction})`), scale, i === 17);
        if (i === 17) await capture(dpi + '-expanded', await evaluate('edgeFixture.settle()'), scale, true);
        await capture(dpi + '-close-' + (i + 1), await evaluate(`edgeFixture.sample(false,${1 - fraction})`), scale, i === 17);
      }
      await evaluate("(async()=>{await edgeFixture.settle();openFrame('ask',false);await new Promise(resolve=>setTimeout(resolve,500));})()");
      await evaluate("safetyButton.click(); new Promise(resolve => setTimeout(resolve,500))");
      assert.equal(await evaluate('dialog.open'), true, 'Control panel did not open.');
      await capture(dpi + '-settings', await evaluate('edgeFixture.region()'), scale, true);
      if (dpi === '100' && await evaluate("Boolean(byId('island-geometry-toggle'))")) {
        await evaluate(`(async()=>{
          const toggle = byId('island-geometry-toggle');
          if(!toggle.checked) toggle.click();
          toggle.scrollIntoView({block:'center'});
          await edgeFixture.tick();
        })()`);
        assert.ok(await evaluate("!byId('island-geometry-debug').hidden && byId('island-geometry-debug').querySelectorAll('rect').length >= 2"),
          'Geometry debug display did not show the window and its regions.');
        await capture(dpi + '-geometry-debug', await evaluate('edgeFixture.region()'), scale, true);
        await evaluate("byId('island-geometry-toggle').click()");
      }
      await evaluate("mode('idle'); new Promise(resolve => setTimeout(resolve,500))");
      console.log(`Captured ${cycles} expand and collapse cycles at ${dpi}% WebView raster scale.`);
    }
    for (const level of ['reduced', 'off']) {
      const state = await evaluate(`(async()=>{
        localStorage.setItem('sophia-motion-level', ${JSON.stringify(level)});
        applyAppearance();
        await edgeFixture.tick();
        const before = edgeFixture.region()[0].width;
        const duration = getComputedStyle(pill).transitionDuration;
        openFrame('ask', false);
        await edgeFixture.tick();
        return {before, after:edgeFixture.region()[0].width, duration, motion:document.body.dataset.motionLevel};
      })()`);
      const duration = state.duration.split(',').map(value => value.trim()).map(value =>
        Number.parseFloat(value) * (value.endsWith('ms') ? 1 : 1000)
      );
      assert.ok(state.motion === level && state.after > state.before && duration.every(ms => ms <= 1),
        `${level} resize was not immediate: ${JSON.stringify(state)}.`);
      await capture('150-' + level, await evaluate('edgeFixture.region()'), 1.5, true);
      await evaluate("mode('idle'); edgeFixture.tick()");
    }
    await evaluate("localStorage.setItem('sophia-motion-level','full'); applyAppearance(); edgeFixture.tick()");
    await call('Emulation.clearDeviceMetricsOverride');
    const nativeGeometry = await evaluate(`(async()=>{
      window.dispatchEvent(new Event('moon-scale'));
      await new Promise(resolve=>setTimeout(resolve,500));
      return {...edgeFixture.nativeRegion(), viewportWidth:innerWidth, viewportHeight:innerHeight, scale:devicePixelRatio};
    })()`);
    fs.writeFileSync(path.join(output, 'native-region.json'), JSON.stringify(nativeGeometry, null, 2));
  } finally {
    socket.close();
    fs.writeFileSync(path.join(output, 'alpha-results.json'),
      JSON.stringify({captured, leakFrames, cycles, scales, failures}, null, 2));
  }
  console.log(`Inspected ${captured} frames. ${leakFrames} contained nontransparent pixels outside the rounded island or dialog.`);
  for (const {label, count, first} of failures) console.log(label, count, first);
  if (!recordOnly) assert.equal(leakFrames, 0, 'Paint leaked outside the allowed silhouette. See island-edge-captures.');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
