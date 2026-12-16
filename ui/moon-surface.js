'use strict';
// One renderer for the island, dialogs and detached tools. No model or native calls.
(() => {
  const ns='http://www.w3.org/2000/svg', surfaces=new Map();
  let frame=0,lastPaint=0,level=0,mouse={x:-1000,y:-1000},lastMouse={x:-1000,y:-1000},speed=0;
  // motion.js already combines the Windows preference with Sophie's setting.
  const reduced=()=>document.body.dataset.motionLevel!=='full';
  const node=(name,attrs={})=>{const el=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);return el;};
  function visible(el){
    if(!el.isConnected||el.localName==='dialog'&&!el.open||!el.getClientRects().length)return false;
    const style=getComputedStyle(el);
    // A modal starts at opacity zero. Skipping it here stops the paint loop
    // when the underlying island is hidden and the pointer stays still.
    return style.visibility!=='hidden'&&(el.localName==='dialog'||style.opacity!=='0');
  }
  function attach(el){
    if(surfaces.has(el))return;
    el.classList.add('moon-surface');
    const svg=node('svg',{'class':'surface-wave','aria-hidden':'true','focusable':'false'}),path=node('path',{'class':'surface-fill'}),line=node('path',{'class':'surface-rim'});
    const gradient=node('linearGradient',{id:'onde-'+el.id,x2:0,y2:1});
    for(const [offset,color] of [[0,'#010204'],[.62,'#02040a'],[1,'#0c1e41']])
      gradient.append(node('stop',{offset,'stop-color':color}));
    path.style.fill='url(#'+gradient.id+')';
    svg.append(gradient,path,line);el.prepend(svg);
    const drops=Array.from({length:4},()=>node('circle',{fill:'#82b8ed',r:0}));
    svg.append(...drops);
    const state={svg,path,line,drops,x:.5,pull:0,start:performance.now()};surfaces.set(el,state);
    new ResizeObserver(()=>{refresh();}).observe(el);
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
  // Match the native hit region to the two lobes and their connecting neck.
  function bridge(el,h){
    if(el.id==='chatgpt-notice')return null;
    const pill=el.parentElement;
    const main=el.id==='pill-surface';
    if(main&&(pill.dataset.mode!=='open'||pill.hasAttribute('data-preview')))return null;
    const header=main?null:el.querySelector(':scope > header');
    if(!main&&!header?.offsetHeight)return null;
    const cap=main?46:header.offsetTop+header.offsetHeight+5;
    const base=cap+(el.id==='remote'?16:24);
    const handle=main?document.querySelector('#expanded > header'):null;
    const inset=handle?Math.max(0,(el.clientWidth-handle.offsetWidth)/2-11):0;
    return h>=base+20?{cap,base,inset}:null;
  }
  function paint(now){
    frame=0;
    if(document.hidden)return;
    const animate=!reduced();
    const active=[...surfaces].filter(([el])=>visible(el));
    if(animate&&active.length)frame=requestAnimationFrame(paint);
    if(now&&now-lastPaint<15)return;
    lastPaint=now;
    const t=animate?(now||performance.now())/1000:0;
    for(const [el,s] of active){
      const rect=el.getBoundingClientRect(),w=rect.width,h=rect.height;
      if(w<6||h<6)continue;
      const radius=Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius)||22,w/2,h/2)-1;
      const r=Math.max(2,radius),pad=1.5,bottom=h-9;
      const near=Math.max(0,1-Math.abs(mouse.y-(rect.bottom-8))/90);
      const over=mouse.x>=rect.left&&mouse.x<=rect.right&&mouse.y>=rect.top-10&&mouse.y<=rect.bottom+12;
      const target=over?Math.max(.05,Math.min(.95,(mouse.x-rect.left)/w)):.5;
      s.x+=(target-s.x)*.22;
      s.pull+=((animate&&over?near*(8+Math.min(speed,14)*.6):0)-s.pull)*.18;
      if(s.width!==w||s.height!==h){
        s.svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
        s.width=w;s.height=h;
      }
      const activity=level*1.6+(el.id==='pill-surface'&&el.parentElement.dataset.mode==='idle'?0:1);
      const age=Math.max(0,t-s.start/1000);
      const pulse=animate&&age<.46?Math.sin(Math.PI*age/.46):0;
      let d=`M${r} ${pad} H${w-r} Q${w-pad} ${pad} ${w-pad} ${r} V${Math.max(r,bottom-r)} Q${w-pad} ${bottom} ${w-r} ${bottom}`;
      let left=r, end=` Q${pad} ${bottom} ${pad} ${Math.max(r,bottom-r)} V${r} Q${pad} ${pad} ${r} ${pad}Z`;
      const join=bridge(el,h);
      if(join){
        const c=w/2,{cap,base,inset}=join;
        const mid=cap/2;
        const progress=animate?Math.min(1,Math.max(0,(age-.10)/.32)):1;
        // Damped opening, followed by a small stretch at the neck.
        const spread=progress===1?1:Math.min(1,1-Math.exp(-6*progress)*(Math.cos(6*progress)+Math.sin(6*progress)));
        const bounce=animate&&age<.7?Math.sin(20*age)*Math.exp(-5*age):0;
        const waist=19+9*bounce;
        const shoulder=56+5*bounce;
        const edge=pad+Math.max(0,c-48-pad)*(1-spread);
        const curve=Math.min(r,(bottom-base)/2,(c-edge)*.48);
        left=edge+curve;
        const neck=Math.min(shoulder,c-left);
        d=`M${inset+r} ${pad} H${w-inset-r} Q${w-inset-pad} ${pad} ${w-inset-pad} ${mid} Q${w-inset-pad} ${cap} ${w-inset-r} ${cap}
          H${c+shoulder} C${c+waist} ${cap} ${c+waist} ${base} ${c+neck} ${base}
          H${w-left} Q${w-edge} ${base} ${w-edge} ${base+curve} V${bottom-curve} Q${w-edge} ${bottom} ${w-left} ${bottom}`;
        end=` Q${edge} ${bottom} ${edge} ${bottom-curve} V${base+curve} Q${edge} ${base} ${left} ${base}
          H${c-neck} C${c-waist} ${base} ${c-waist} ${cap} ${c-shoulder} ${cap} H${inset+r} Q${inset+pad} ${cap} ${inset+pad} ${mid} Q${inset+pad} ${pad} ${inset+r} ${pad}Z`;
      }
      // Tiny beads remain inside the native bridge and disappear after settling.
      const splash=join&&animate?(age-.19)/.34:-1;
      if(splash>=0&&splash<1){
        s.splash=true;
        s.drops.forEach((dot,i)=>{
          const outer=i>1;
          dot.setAttribute('cx',w/2+(i%2?1:-1)*((outer?42:36)+splash*(outer?14:11)));
          dot.setAttribute('cy',join.base-2-Math.sin(Math.PI*splash)*(join.base-join.cap)*(outer ? .72 : .46));
          dot.setAttribute('r',(outer?1.4:1.9)*Math.sin(Math.PI*splash));
        });
      }else if(s.splash){
        s.splash=false;
        for(const dot of s.drops)dot.setAttribute('r',0);
      }
      // The envelope stays inside the native rounded region at every animation phase.
      const samples=Math.ceil(w/3);
      for(let i=samples;i>=0;i--){
        const u=i/samples,x=left+(w-2*left)*u,env=Math.sin(u*Math.PI)**1.4;
        const wave=animate?(1.1+activity)*Math.sin(u*29-t*2.7)*Math.sin(u*13+t*.8):0;
        const pointer=s.pull*Math.exp(-(((x-w*s.x)/(w*.1))**2));
        // A single droplet spreads across the rim, inside the native click region.
        const drop=pulse*(12*Math.exp(-(((u-.5)/(.055+age*.25))**2))-4+2*Math.cos(30*u-age*18));
        const y=bottom+env*Math.max(-6,Math.min(7,wave*.75+pointer+drop));
        d+=` L${x.toFixed(2)} ${y.toFixed(2)}`;
      }
      d+=end;
      // Keep game boards and text inside the spreading drop during entry.
      const content=el.id==='pill-surface'?document.getElementById('pill-content'):el;
      if(content&&join&&animate&&age<.44){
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
      c.clearRect(0,0,480,70);c.strokeStyle=g;c.lineWidth=5;c.lineCap='round';c.beginPath();
      const rect=canvas.getBoundingClientRect(),at=(mouse.x-rect.left)/rect.width;
      for(let i=0;i<48;i++){const u=i/47,p=Math.abs(Math.sin(u*22-t*2)*Math.cos(u*11+t*1.7));const height=2+(5+level*21)*p+(!animate?0:8*Math.exp(-(((u-at)/.1)**2)));c.moveTo(i*10+4,35-height);c.lineTo(i*10+4,35+height)}c.stroke();
    }
    speed*=.8;
  }
  function refresh(){cancelAnimationFrame(frame);frame=0;lastPaint=0;paint(0);}
  window.moonSurface={refresh,bridge,setLevel(value){level=Math.max(0,Math.min(1,Number(value)||0));if(!frame)refresh();}};
  document.addEventListener('pointermove',e=>{speed=Math.min(24,Math.hypot(e.clientX-lastMouse.x,e.clientY-lastMouse.y));mouse=lastMouse={x:e.clientX,y:e.clientY};if(!frame&&!reduced())refresh();},{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>{mouse={x:-1000,y:-1000};});
  document.addEventListener('visibilitychange',refresh);
  new MutationObserver(records=>{
    if(records.some(r=>r.type==='childList'&&[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('dialog')||n.querySelector('dialog')))))discover();
    for(const r of records){
      if(r.type!=='attributes'||r.oldValue===r.target.getAttribute(r.attributeName))continue;
      const el=r.target.id==='pill'||r.target.id==='tools-toggle'?document.getElementById('pill-surface'):r.target;
      const state=surfaces.get(el);
      if(state&&r.attributeName!=='data-motion-level'&&r.target.dataset.mode!=='idle')state.start=performance.now();
    }
    if(records.some(r=>r.type==='attributes'))refresh();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['open','aria-expanded','data-page','data-game','data-mode','data-preview','data-motion-level']});
  discover();
})();
