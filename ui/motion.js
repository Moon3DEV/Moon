'use strict';

const frameAnimations=new WeakMap();
function animateFrame(element){
  if(!element || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  frameAnimations.get(element)?.cancel();
  frameAnimations.set(element,element.animate(
    [{opacity:.45,translate:'0 5px'},{opacity:1,translate:'0 0'}],
    {duration:230,easing:'cubic-bezier(.2,.75,.25,1)'}
  ));
}
