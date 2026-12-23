'use strict';
// One renderer for the island, dialogs and detached tools. No model or native calls.
(() => {
  const ns='http://www.w3.org/2000/svg', surfaces=new Map();
  const appearance='sophie-light-appearance';
  const syncAppearance=()=>document.body.toggleAttribute('data-moonlight',localStorage.getItem(appearance)==='true');
  function setLight(enabled){
    localStorage.setItem(appearance,String(enabled));
    syncAppearance();
  }
  syncAppearance();
  window.addEventListener('storage',e=>{if(!e.key||e.key===appearance)syncAppearance();});
  let frame=0,lastPaint=0,fastUntil=0,level=0,mouse={x:-1000,y:-1000},lastMouse={x:-1000,y:-1000},speed=0;
  // motion.js already combines the Windows preference with Sophie's setting.
  const reduced=()=>document.body.dataset.motionLevel!=='full';
  const node=(name,attrs={})=>{const el=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);return el;};
  function visible(el){
    if(!el.isConnected||el.localName==='dialog'&&!el.open||!el.getClientRects().length)return false;
    const style=getComputedStyle(el);
    // A modal starts at opacity zero. Skipping it here stops the paint loop
    // when the underlying island is hidden and the pointer stays still.
    if(style.visibility==='hidden')return false;
    if(el.id==='pill-surface')return !el.parentElement.querySelector('dialog[open]');
    return el.localName==='dialog'||style.opacity!=='0';
  }
  function attach(el){
    if(surfaces.has(el))return;
    el.classList.add('moon-surface');
    const svg=node('svg',{'class':'surface-wave','aria-hidden':'true','focusable':'false'}),path=node('path',{'class':'surface-fill'}),line=node('path',{'class':'surface-rim'});
    const gradient=node('linearGradient',{id:'onde-'+el.id,x2:0,y2:1});
    for(const [offset,color] of [[0,'var(--island-top)'],[.68,'var(--island-base)'],[1,'var(--island-base)']])
      gradient.append(node('stop',{offset,'stop-color':color}));
    const rim=node('linearGradient',{id:'rim-'+el.id});
    for(const [offset,opacity] of [[0,0],[.25,.55],[.5,1],[.75,.65],[1,0]])
      rim.append(node('stop',{offset,'stop-color':offset===.5?'#d5e9ff':'#91b8ff','stop-opacity':opacity}));
    const shine=node('path',{fill:'none',stroke:'url(#'+rim.id+')','stroke-width':1.25});
    path.style.fill='url(#'+gradient.id+')';
    svg.append(gradient,rim,path,line,shine);el.prepend(svg);
    const state={svg,path,line,shine,x:.5,pull:0,start:performance.now()};
    surfaces.set(el,state);
    if(el.matches('#pill-surface,#remote'))followArtwork(el,gradient.lastElementChild);
    new ResizeObserver(()=>{refresh();}).observe(el);
  }
  // Sample only the local cover that the existing player has already decoded.
  // Keep the tint dark for legibility and reset it when leaving Music.
  function followArtwork(el,stop){
    const cover=document.querySelector('#p-music .record img,#remote .record img');
    if(!cover)return;
    const base='var(--island-base)';
    let tint=base;
    const apply=()=>{
      const music=el.id==='remote'||el.parentElement.matches('[data-page=music][data-mode=open],[data-mode=idle]:has(#mini-track:not(:empty))');
      stop.setAttribute('stop-color',music&&!cover.hidden?tint:base);
    };
    const sample=()=>{
      tint=base;
      if(cover.naturalWidth&&cover.currentSrc.startsWith('data:image/')){
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=1;
        const ctx=canvas.getContext('2d');
        if(ctx){
          ctx.drawImage(cover,0,0,1,1);
          const [red,green,blue]=ctx.getImageData(0,0,1,1).data;
          tint='color-mix(in srgb, var(--island-base) 85%, rgb('+red+' '+green+' '+blue+'))';
        }
      }
      apply();
    };
    cover.addEventListener('load',sample);
    cover.addEventListener('error',sample);
    const observer=new MutationObserver(apply);
    observer.observe(cover,{attributes:true,attributeFilter:['hidden']});
    if(el.id==='pill-surface')observer.observe(el.parentElement,{attributes:true,attributeFilter:['data-mode','data-page']});
    if(cover.complete)sample();
  }
  function discover(){
    for(const head of document.querySelectorAll('#expanded > header,dialog > header,#remote > header,#tool-shell > header')){
      if(head.querySelector('.little-moon'))continue;
      const face=head.querySelector('use[href="#moon-face-mark"]')?.parentNode||node('svg',{'aria-hidden':'true'});
      if(!face.firstChild)face.append(node('use',{href:'#moon-face-mark'}));
      face.removeAttribute('viewBox');face.classList.add('little-moon');head.prepend(face);
    }
    for(const el of document.querySelectorAll('#pill-surface,dialog,#remote,#tool-shell'))attach(el);
    refresh();
  }
  // A shaped playback progress bar, using the player's actual elapsed fraction.
  // The decorative bars are not an audio analyser or a seek control.
  const progress=document.getElementById('song-progress');
  if(progress){
    const wave=node('svg',{viewBox:'0 0 360 28',preserveAspectRatio:'none','class':'track-wave','aria-hidden':'true'});
    const fill=node('linearGradient',{id:'played'});
    const elapsed=node('stop',{'stop-color':'var(--accent)'}),remaining=node('stop',{'stop-color':'var(--unplayed)'});
    fill.append(elapsed,remaining);
    wave.append(fill);
    let bars='';
    for(let i=0;i<80;i++){
      const height=2+Math.abs(Math.sin(i*.47)*Math.cos(i*.13))*8+Math.sin(i*1.25)**2*2;
      bars+='M'+(2+i*4.5)+' '+(14-height)+'v'+height*2;
    }
    wave.append(node('path',{d:bars,stroke:'url(#played)','stroke-width':2.6,'stroke-linecap':'round'}));
    progress.after(wave);
    const sync=()=>{
      const value=progress.value/progress.max;
      for(const stop of [elapsed,remaining])stop.setAttribute('offset',value);
    };
    new MutationObserver(sync).observe(progress,{attributes:true,attributeFilter:['value','max']});
    sync();
  }
  // Match the native hit region to the two lobes and their connecting neck.
  // An upright island (docked on the left or right) is drawn as the level shape turned sideways.
  // turned() says which way: null, "left" (the handle on the left) or "right".
  function turned(el){
    if(el.id!=="pill-surface"||!document.body.hasAttribute("data-island-side")&&!el.parentElement.hasAttribute("data-standing"))return null;
    if(getComputedStyle(el.parentElement).getPropertyValue("--upright").trim()!=="1")return null;
    return document.body.dataset.dock.endsWith("right")?"right":"left";
  }
  // Resting in a corner the island bends around it, an L (--corner-l, moon-island.css).
  // bent() says which way it opens: null, "left" (the corner on the left) or "right".
  function bent(el){
    if(el.id!=="pill-surface"||!document.body.hasAttribute("data-island-corner"))return null;
    if(getComputedStyle(el.parentElement).getPropertyValue("--corner-l").trim()!=="1")return null;
    return document.body.dataset.dock.endsWith("right")?"right":"left";
  }
  // h is the height of the shape as drawn: the width on screen when turned.
  function bridge(el,h){
    if(el.id==='chatgpt-notice')return null;
    const pill=el.parentElement;
    const main=el.id==='pill-surface';
    if(main&&(pill.dataset.mode!=='open'||pill.matches('[data-preview],[data-music-peek],[data-review][data-page=ask]:not([data-activity])')))return null;
    const header=main?document.querySelector('#expanded > header'):el.querySelector(':scope > header');
    if(!header?.offsetHeight)return null;
    // Use the same settled geometry for painting and the Windows hit region.
    const cap=main?53:header.offsetTop+header.offsetHeight+7;
    const gap=el.id==='remote'?20:el.id==='tool-shell'?25:24;
    const base=cap+Math.min(gap,Math.max(14,(h-cap-18)*.65));
    const side=main&&turned(el);
    const inset=Math.max(0,((side?el.clientHeight:el.clientWidth)-(side?header.offsetHeight:header.offsetWidth))/2-(main?0:10));
    return h>=base+18?{cap,base,inset}:null;
  }
  function paint(now){
    frame=0;
    if(document.hidden)return;
    const animate=!reduced();
    // Ease back to 30 fps at rest. Keep the higher rate while following a pointer.
    const interval=speed>.1||level>.02||now<fastUntil?8:28;
    if(now&&now-lastPaint<interval){frame=requestAnimationFrame(paint);return;}
    const active=[...surfaces].filter(([el])=>visible(el));
    lastPaint=now;
    const t=animate?(now||performance.now())/1000:0;
    const playing=document.getElementById('moon-face-mark')?.hasAttribute('data-music');
    for(const [el,s] of active){
      const box=el.getBoundingClientRect(),side=turned(el),corner=bent(el);
      // Drawn as if level: w across the handle, h away from it. The pointer is moved into the same frame.
      const w=side?el.clientHeight:el.clientWidth,h=side?el.clientWidth:el.clientHeight;
      const rect=side?{left:0,top:0,right:w,bottom:h}:box;
      const pointer=side?{x:document.body.hasAttribute("data-island-up")?box.bottom-mouse.y:mouse.y-box.top,y:side==="left"?mouse.x-box.left:box.right-mouse.x}:mouse;
      if(w<6||h<6)continue;
      const radius=Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius)||22,w/2,h/2)-1;
      const r=Math.max(2,radius),pad=1.5;
      let bottom=h-9;
      // A mirrored island (panels opening upwards) has its rim at the top of the screen box.
      const my=!side&&el.closest("#pill")&&document.body.hasAttribute("data-island-up")?rect.top+rect.bottom-pointer.y:pointer.y;
      const near=Math.max(0,1-Math.abs(my-(rect.bottom-8))/Math.min(135,h+30));
      const over=pointer.x>=rect.left&&pointer.x<=rect.right&&my>=rect.top-10&&my<=rect.bottom+12;
      const target=over?Math.max(.05,Math.min(.95,(pointer.x-rect.left)/w)):.5;
      const dt=Math.min(50,Math.max(1,(now||performance.now())-(s.last||0)));
      s.last=now||performance.now();
      s.x+=(target-s.x)*(1-Math.exp(-dt/52));
      const desired=animate&&over?near*5:0;
      s.pull+=(desired*(1+Math.min(speed,14)*.018)-s.pull)*(1-Math.exp(-dt/105));
      const orient=side||(corner==="right"?"flip":null);
      if(s.width!==w||s.height!==h||s.side!==orient){
        s.svg.setAttribute('viewBox',side?`0 0 ${h} ${w}`:`0 0 ${w} ${h}`);
        // Turned: the level drawing's top (the handle) goes to the docked side.
        // Bent into a right-hand corner: the left-hand L, flipped.
        const turn=side==="left"?"matrix(0 1 1 0 0 0)":side==="right"?`matrix(0 1 -1 0 ${h} 0)`:orient==="flip"?`matrix(-1 0 0 1 ${w} 0)`:"";
        for(const p of [s.path,s.line,s.shine])turn?p.setAttribute("transform",turn):p.removeAttribute("transform");
        s.width=w;s.height=h;s.side=orient;
      }
      if(corner){
        // One arm along the edge with the face in the corner, one down the side; rounded ends, and the outer and
        // inner corners rounded alike.
        const t=53,p=1.5,inner=22,end=t/2,round=22;
        const d=`M${p} ${p+round} A${round} ${round} 0 0 1 ${p+round} ${p} H${w-p-end} A${end} ${end} 0 0 1 ${w-p-end} ${p+t} H${p+t+inner} A${inner} ${inner} 0 0 0 ${p+t} ${p+t+inner} V${h-p-end} A${end} ${end} 0 0 1 ${p} ${h-p-end}Z`;
        s.path.setAttribute("d",d);s.line.setAttribute("d",d);s.shine.setAttribute("d","");
        continue;
      }
      const activity=level*1.35+(playing ? .6 : 0);
      const age=Math.max(0,t-s.start/1000);
      if(animate&&age<.7)fastUntil=Math.max(fastUntil,s.start+700);
      const pulse=animate&&age<.72?Math.sin(Math.PI*age/.72):0;
      let d=`M${r} ${pad} H${w-r} Q${w-pad} ${pad} ${w-pad} ${r} V${Math.max(r,bottom-r)} Q${w-pad} ${bottom} ${w-r} ${bottom}`;
      let left=r, end=` Q${pad} ${bottom} ${pad} ${Math.max(r,bottom-r)} V${r} Q${pad} ${pad} ${r} ${pad}Z`;
      const join=bridge(el,h);
      if(join){
        const c=w/2,{cap,base,inset}=join;
        const mid=cap/2;
        // Grow down from the handle before widening. Never resize the actual
        // board or move a hit target as the liquid contour unfolds.
        const progress=animate?Math.min(1,Math.max(0,(age-.055)/.335)):1;
        const spread=1-(1-progress)**3;
        const depth=animate?1-(1-Math.min(1,age/.34))**3:1;
        bottom=base+Math.min(bottom-base,12)+(Math.max(0,bottom-base-12))*depth;
        const bounce=animate&&age<.7?Math.sin(20*age)*Math.exp(-5*age):0;
        const waist=13+4*bounce;
        const corner=Math.min(mid,r);
        const shoulder=Math.min(49+4*bounce,c*.65);
        const edge=pad+Math.max(0,c-32-pad)*(1-spread);
        const curve=Math.min(r,(bottom-base)/2,(c-edge)*.48);
        const upper=Math.min(corner,curve);
        left=edge+curve;
        const neck=Math.min(shoulder,c-edge-upper);
        d=`M${inset+r} ${pad} H${w-inset-r} Q${w-inset-pad} ${pad} ${w-inset-pad} ${mid} Q${w-inset-pad} ${cap} ${w-inset-corner} ${cap}
          H${c+shoulder} C${c+waist+4} ${cap} ${c+waist} ${cap+4} ${c+waist} ${(cap+base)/2} S${c+waist+4} ${base} ${c+neck} ${base}
          H${w-edge-upper} Q${w-edge} ${base} ${w-edge} ${base+upper} V${bottom-curve} Q${w-edge} ${bottom} ${w-left} ${bottom}`;
        end=` Q${edge} ${bottom} ${edge} ${bottom-curve} V${base+upper} Q${edge} ${base} ${edge+upper} ${base}
          H${c-neck} C${c-waist-4} ${base} ${c-waist} ${base-4} ${c-waist} ${(cap+base)/2} S${c-waist-4} ${cap} ${c-shoulder} ${cap} H${inset+corner} Q${inset+pad} ${cap} ${inset+pad} ${mid} Q${inset+pad} ${pad} ${inset+r} ${pad}Z`;
      }
      // The envelope stays inside the native rounded region at every animation phase.
      const samples=Math.max(2,Math.ceil((w-2*left)/5));
      const phase=animate?t:0;
      let prevX=w-left,prevY=bottom,edgePath='M'+prevX+' '+bottom;
      for(let i=samples;i>=0;i--){
        const u=i/samples,x=left+(w-2*left)*u,env=Math.min(1,Math.sin(u*Math.PI)*3);
        const wave=animate?(.75+activity)*(Math.sin(u*13-phase*2.35)+.42*Math.cos(u*29+phase*2.9)+.2*Math.sin(u*45-phase*3)):0;
        const distance=(x-w*s.x)/Math.min(38,w*.11);
        const pointer=animate?s.pull*(1.45*Math.exp(-(distance**2)/.68)-.36*Math.exp(-(distance**2)/4)
          +.018*speed*Math.cos(5*distance)*Math.exp(-(distance**2)/8)):0;
        // A single droplet spreads across the rim, inside the native click region.
        const drop=pulse*(6*Math.exp(-(((u-.5)/(.075+age*.3))**2))-1+.8*Math.cos(30*u-age*18));
        const y=bottom+env*Math.max(-4,Math.min(6,wave+pointer+drop));
        edgePath+=` Q${prevX.toFixed(1)} ${prevY.toFixed(1)} ${((prevX+x)/2).toFixed(1)} ${((prevY+y)/2).toFixed(1)}`;
        prevX=x;prevY=y;
      }
      edgePath+=' L'+left+' '+bottom;
      d+=edgePath.replace(/^M/,' L')+end;
      s.shine.setAttribute('d',edgePath);
      // Keep game boards and text inside the spreading drop during entry.
      const content=el.id==='pill-surface'?document.getElementById('pill-content'):el;
      if(content&&join&&animate&&age<.52&&!side){
        content.style.clipPath='path("'+d.replace(/\s+/g,' ')+'")';
        s.clipped=true;
      }else if(content&&s.clipped){
        content.style.removeProperty('clip-path');
        s.clipped=false;
      }
      s.path.setAttribute('d',d);s.line.setAttribute('d',d);
    }
    const canvas=document.getElementById('preview-signal');
    if(canvas&&visible(canvas)){
      const c=canvas.getContext('2d'),g=c.createLinearGradient(0,0,480,0);g.addColorStop(0,'#548bf4');g.addColorStop(.5,'#b3dcff');g.addColorStop(1,'#548bf4');
      c.clearRect(0,0,480,70);c.strokeStyle=g;c.lineWidth=16;c.lineCap='round';c.beginPath();
      const rect=canvas.getBoundingClientRect(),at=(mouse.x-rect.left)/rect.width;
      for(let i=0;i<11;i++){
        const u=i/10,peak=Math.exp(-(((u-.5)/.25)**2));
        const pulse=animate?Math.sin(u*17-t*6):0;
        const height=Math.min(26,3+(15+level*10+5*pulse)*peak+(animate?6*Math.exp(-(((u-at)/.1)**2)):0));
        c.moveTo(i*45+15,35-height);c.lineTo(i*45+15,35+height);
      }
      c.stroke();
    }
    speed*=.8;
    if(animate&&active.length)frame=requestAnimationFrame(paint);
  }
  function refresh(){cancelAnimationFrame(frame);frame=0;lastPaint=0;paint(0);}
  window.moonSurface={refresh,bridge,turned,bent,setLight,setLevel(value){level=Math.max(0,Math.min(1,Number(value)||0));if(!frame)refresh();}};
  document.addEventListener('pointermove',e=>{
    speed=Math.min(24,Math.hypot(e.clientX-lastMouse.x,e.clientY-lastMouse.y));
    mouse=lastMouse={x:e.clientX,y:e.clientY};
    if(!frame&&!reduced())frame=requestAnimationFrame(paint);
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>{mouse=lastMouse={x:-1000,y:-1000};if(!frame)refresh();});
  document.addEventListener('visibilitychange',refresh);
  new MutationObserver(records=>{
    if(records.some(r=>r.type==='childList'&&[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('dialog')||n.querySelector('dialog')))))discover();
    let changed=false;
    for(const r of records){
      if(r.type!=='attributes'||r.oldValue===r.target.getAttribute(r.attributeName))continue;
      if(r.attributeName==='data-motion-level'||r.attributeName==='data-music'){changed=true;continue;}
      if(r.attributeName==='aria-pressed'&&!r.target.matches(':is([data-section],[data-memory-tab],.skills-tabs button)[aria-pressed=true],#chess-puzzles'))continue;
      if(r.attributeName==='aria-expanded'&&r.target.id!=='tools-toggle')continue;
      const el=r.target.closest('dialog,#tool-shell,#remote')||document.getElementById('pill-surface');
      const state=surfaces.get(el);
      if(!state)continue;
      changed=true;
      if(r.target.dataset.mode!=='idle')state.start=performance.now();
    }
    if(changed)refresh();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['open','aria-expanded','aria-pressed','data-page','data-game','data-mode','data-preview','data-motion-level','data-music','data-lyrics','data-view','data-review','data-music-peek','data-standing']});
  document.addEventListener('change',event=>{
    if(!event.target.matches('#mate-depth,.game-toolbar select,.word-setup select'))return;
    const el=event.target.closest('dialog,#tool-shell')||document.getElementById('pill-surface');
    const state=surfaces.get(el);
    if(state){state.start=performance.now();refresh();}
  },true);
  discover();
})();
