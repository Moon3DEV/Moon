'use strict';
// Sophie's whole face: shapes, expressions, headphones and when to show them.
// Any page or new design gets all of it with <svg><use href="#moon-face-mark"/></svg>.
// Moon reports what is happening with sophieFace.set({mood, music}). See sophieFaceState below.
function sophieFaceState(show,{now=Date.now,later=setTimeout,cancel=clearTimeout}={}){
  const moods=['idle','listening','thinking','working','needs-me','replying','error','happy','sleepy'];
  const busy=['thinking','working','needs-me'],brief=['happy','error'];
  const briefly=2000,sleepAfter=180000;
  let mood='idle',music=false,moment='',momentTimer=0,sleepTimer=0,asleep=false,shown='',lastWake=-Infinity;
  function update(){
    const face=moment||(mood==='idle'&&asleep&&!music?'sleepy':mood);
    const next=face+' '+music;
    if(next!==shown){shown=next;show({face,music});}
  }
  function rest(){cancel(sleepTimer);sleepTimer=later(()=>{asleep=true;update();},sleepAfter);}
  function endMoment(){cancel(momentTimer);moment='';}
  return {
    set(change={}){
      if('music' in change)music=!!change.music;
      if('mood' in change){
        const next=moods.includes(change.mood)?change.mood:'idle';
        if(brief.includes(next)){
          // Good and bad news show for a moment, then the face returns to what Moon is doing.
          cancel(momentTimer);moment=next;mood='idle';momentTimer=later(()=>{moment='';update();},briefly);
        }else{
          if(busy.includes(next))endMoment();
          mood=next==='sleepy'?'idle':next;
        }
        asleep=next==='sleepy';
      }
      if(!asleep)rest();
      update();
    },
    wake(){
      if(!asleep&&now()-lastWake<1000)return;
      lastWake=now();asleep=false;rest();update();
    }
  };
}
if(typeof window!=='undefined')(() => {
  document.body.insertAdjacentHTML('afterbegin',`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <defs><radialGradient id="lunar" cx=".31" cy=".21" r=".8">
      <stop stop-color="#f6fbff"/><stop offset=".58" stop-color="#a5ceff"/><stop offset="1" stop-color="#5683e0"/>
    </radialGradient></defs>
    <style>
      #moon-face-mark [data-for] { display: none; }
      ${['listening','thinking','working','needs-me','replying','error','happy','sleepy'].map(name=>`#moon-face-mark[data-face=${name}] [data-for~=${name}]`).join()},
      #moon-face-mark[data-music] [data-for=music] { display: inline; }
      #moon-face-mark:is([data-face=happy],[data-face=sleepy]) #midnight-eyes { display: none; }
      #moon-face-mark .ink { fill: none; stroke: #081933; stroke-width: 5.5; stroke-linecap: round; stroke-linejoin: round; }
      #moon-face-mark .eye { transform-box: fill-box; transform-origin: center; }
      #moon-face-mark :is(.look,.talk) { transform-box: fill-box; transform-origin: center; }
      #face-head { transform-origin: 60px 60px; }
      svg:has(> use[href="#moon-face-mark"]) { overflow: visible; }
      #moon-face-mark[data-face=listening] .eye { transform: scale(1.28,1.18); }
      #moon-face-mark[data-face=thinking] .look { transform: translate(5px,-8px); }
      #moon-face-mark[data-face=working] .eye { transform: translateY(3px) scaleY(.62); }
      #moon-face-mark[data-face=error] .eye { transform: scaleY(.8); }
      body[data-motion-level=full]:not([data-page-hidden]) #moon-face-mark[data-face=thinking] .look { animation: face-think 3.2s ease-in-out infinite; }
      body[data-motion-level=full]:not([data-page-hidden]) #moon-face-mark[data-face=working] .look { animation: face-scan 1.8s ease-in-out infinite; }
      body[data-motion-level=full]:not([data-page-hidden]) #moon-face-mark[data-face=replying] .talk { animation: face-talk .34s ease-in-out infinite alternate; }
      body[data-motion-level=full]:not([data-page-hidden]) #moon-face-mark[data-face=sleepy] #face-head { animation: face-breathe 4.5s ease-in-out infinite; }
      /* With music on she dances: a dip and a tilt to each side on the beat, headphones and all. */
      body[data-motion-level=full]:not([data-page-hidden]) #moon-face-mark[data-music] #face-head { animation: face-dance 1.05s ease-in-out infinite; }
      body[data-motion-level=full]:not([data-page-hidden]) #moon-face-mark[data-music][data-face=idle] .eye { animation: face-dance-eyes 1.05s ease-in-out infinite; }
      @keyframes face-think { 0%,40%,100% { transform: translate(6px,-8px); } 55%,85% { transform: translate(-6px,-8px); } }
      @keyframes face-scan { 0%,100% { transform: translateX(-6px); } 50% { transform: translateX(6px); } }
      @keyframes face-talk { from { transform: scaleY(.45); } to { transform: scaleY(1.1); } }
      @keyframes face-breathe { 50% { transform: translateY(2.5px); } }
      @keyframes face-dance {
        0%, 100% { transform: translateY(0) rotate(0); }
        20% { transform: translateY(6px) rotate(-11deg) scale(1.05,.94); }
        45% { transform: translateY(-5px) rotate(0) scale(.97,1.04); }
        70% { transform: translateY(6px) rotate(11deg) scale(1.05,.94); }
        90% { transform: translateY(-3px) rotate(0); }
      }
      @keyframes face-dance-eyes { 0%, 45%, 90%, 100% { transform: none; } 20%, 70% { transform: scaleY(.55); } }
    </style>
    <symbol id="moon-face-mark" viewBox="0 0 120 120" stroke="none">
      <g id="face-head">
        <circle cx="60" cy="60" r="52" fill="url(#lunar)" stroke="#cae6ff" stroke-opacity=".38" stroke-width="1.5"/>
        <g id="gaze">
          <g class="look"><g id="midnight-eyes" fill="#102343">
            <rect class="eye" x="39" y="47" width="11" height="26" rx="6"/><rect class="eye" x="70" y="47" width="11" height="26" rx="6"/>
          </g></g>
          <path class="ink" data-for="happy" d="M35 62q9-14 18 0M67 62q9-14 18 0"/>
          <path class="ink" data-for="sleepy" d="M35 60q9 8 18 0M67 60q9 8 18 0"/>
          <path class="ink" data-for="listening" d="M36 37q8.5-8 17 0M67 37q8.5-8 17 0"/>
          <path class="ink" data-for="working" d="M36 46h17M67 46h17"/>
          <path class="ink" data-for="needs-me" d="M36 41h16M67 33q9-8 18 0"/>
          <path class="ink" data-for="error" d="M35 43l16-7M85 43l-16-7"/>
          <path class="ink" data-for="thinking" d="M55 86h13"/>
          <path class="ink" data-for="working" d="M53 85h14"/>
          <path class="ink" data-for="happy" d="M44 77q16 17 32 0"/>
          <path class="ink" data-for="error" d="M50 89q10-10 20 0"/>
          <path class="ink" data-for="listening" d="M53 84q7 5 14 0"/>
          <ellipse data-for="needs-me sleepy" cx="60" cy="86" rx="5" ry="5.5" fill="#081933"/>
          <ellipse class="talk" data-for="replying" cx="60" cy="86" rx="9" ry="7" fill="#081933"/>
        </g>
        <g data-for="music">
          <path d="M11 60a49 49 0 0 1 98 0" fill="none" stroke="#2c4fd0" stroke-width="8"/>
          <rect x="2" y="49" width="19" height="35" rx="8.5" fill="#2c4fd0"/>
          <rect x="99" y="49" width="19" height="35" rx="8.5" fill="#2c4fd0"/>
        </g>
      </g>
    </symbol></svg>`);
  const mark=document.getElementById('moon-face-mark'),gaze=document.getElementById('gaze');
  function draw({face='idle',music=false}={}){
    if(mark.dataset.face!==face)mark.dataset.face=face;
    mark.toggleAttribute('data-music',music);
    if(face!=='idle')gaze.removeAttribute('transform');
  }
  // Only the main window calls set(). The other windows copy the face it shows.
  let state;
  window.sophieFace={
    draw,
    set(change){
      if(!state){
        state=sophieFaceState(face=>{draw(face);try{localStorage.setItem('sophie-face',JSON.stringify(face));}catch{}});
        for(const name of ['pointerdown','pointermove','keydown'])document.addEventListener(name,()=>state.wake(),{passive:true,capture:true});
      }
      state.set(change);
    },
    shown(){try{return JSON.parse(localStorage.getItem('sophie-face'))||{};}catch{return {};}}
  };
  draw(window.sophieFace.shown());
  window.addEventListener('storage',e=>{if(!state&&e.key==='sophie-face'){draw(window.sophieFace.shown());window.dispatchEvent(new Event('sophie-face'));}});
  document.addEventListener('pointermove',e=>{
    if(document.body.dataset.motionLevel!=='full'||mark.dataset.face!=='idle'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const face=[...document.querySelectorAll('use[href="#moon-face-mark"]')].reverse().find(el=>el.getBoundingClientRect().width);
    if(!face)return;
    const r=face.getBoundingClientRect();
    gaze.setAttribute('transform',`translate(${8*Math.tanh((e.clientX-r.left-r.width/2)/90)} ${6*Math.tanh((e.clientY-r.top-r.height/2)/75)})`);
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>gaze.removeAttribute('transform'));
})();
