'use strict';
(() => {
  document.body.insertAdjacentHTML('afterbegin',`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <defs><radialGradient id="lunar" cx=".35" cy=".24" r=".8">
      <stop stop-color="#f6fbff"/><stop offset=".58" stop-color="#a8d1ff"/><stop offset="1" stop-color="#477ee4"/>
    </radialGradient></defs>
    <symbol id="moon-face-mark" viewBox="0 0 120 120" stroke="none">
      <circle cx="60" cy="60" r="52" fill="url(#lunar)" stroke="#cae6ff" stroke-width="2"/>
      <g id="gaze"><g id="midnight-eyes" fill="#081933">
        <rect x="39" y="47" width="11" height="26" rx="6"/><rect x="70" y="47" width="11" height="26" rx="6"/>
      </g></g>
    </symbol></svg>`);
  const gaze=document.getElementById('gaze');
  document.addEventListener('pointermove',e=>{
    if(document.body.dataset.motionLevel!=='full'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const face=[...document.querySelectorAll('use[href="#moon-face-mark"]')].reverse().find(el=>el.getBoundingClientRect().width);
    if(!face)return;
    const r=face.getBoundingClientRect();
    gaze.setAttribute('transform',`translate(${8*Math.tanh((e.clientX-r.left-r.width/2)/90)} ${6*Math.tanh((e.clientY-r.top-r.height/2)/75)})`);
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>gaze.removeAttribute('transform'));
})();
