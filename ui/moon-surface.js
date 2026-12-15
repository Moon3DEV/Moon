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
    const state={svg,path,line,x:.5,pull:0,start:performance.now()};surfaces.set(el,state);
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
  function paint(now){
    frame=0;
    if(document.hidden)return;
    const animate=!reduced();
    const active=[...surfaces].filter(([el])=>visible(el));
    if(animate&&active.length)frame=requestAnimationFrame(paint);
    if(now&&now-lastPaint<32)return;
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
      // The envelope stays inside the native rounded region at every animation phase.
      for(let i=64;i>=0;i--){
        const u=i/64,x=r+(w-2*r)*u,env=Math.sin(u*Math.PI)**1.4;
        const wave=animate?(1.1+activity)*Math.sin(u*29-t*2.7)*Math.sin(u*13+t*.8):0;
        const pointer=s.pull*Math.exp(-(((x-w*s.x)/(w*.1))**2));
        // A single droplet spreads across the rim, inside the native click region.
        const drop=pulse*(12*Math.exp(-(((u-.5)/(.055+age*.25))**2))-4+2*Math.cos(30*u-age*18));
        const y=bottom+env*Math.max(-6,Math.min(7,wave*.75+pointer+drop));
        d+=` L${x.toFixed(2)} ${y.toFixed(2)}`;
      }
      d+=` Q${pad} ${bottom} ${pad} ${Math.max(r,bottom-r)} V${r} Q${pad} ${pad} ${r} ${pad}Z`;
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
  window.moonSurface={refresh,setLevel(value){level=Math.max(0,Math.min(1,Number(value)||0));if(!frame)refresh();}};
  document.addEventListener('pointermove',e=>{speed=Math.min(24,Math.hypot(e.clientX-lastMouse.x,e.clientY-lastMouse.y));mouse=lastMouse={x:e.clientX,y:e.clientY};if(!frame&&!reduced())refresh();},{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>{mouse={x:-1000,y:-1000};});
  document.addEventListener('visibilitychange',refresh);
  new MutationObserver(records=>{
    if(records.some(r=>r.type==='childList'&&[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('dialog')||n.querySelector('dialog')))))discover();
    for(const r of records){
      if(r.type!=='attributes'||r.oldValue===r.target.getAttribute(r.attributeName))continue;
      const el=r.target.id==='pill'?document.getElementById('pill-surface'):r.target;
      const state=surfaces.get(el);
      if(state&&r.target.dataset.mode!=='idle')state.start=performance.now();
    }
    if(records.some(r=>r.type==='attributes'))refresh();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['open','data-page','data-game','data-mode','data-preview','data-motion-level']});
  discover();
})();
