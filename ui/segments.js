function segmented(select){
  const group=document.createElement('div');group.className='segments';group.role='group';group.setAttribute('aria-label',select.getAttribute('aria-label')||select.parentElement.firstChild.textContent.trim());
  select.after(group);select.classList.add('source-control');
  function render(){
    group.hidden=select.hidden;group.replaceChildren();
    for(const opt of select.options){const b=document.createElement('button');b.type='button';b.textContent=select.id==='music-mode'?(opt.value==='auto'?'Automatic':'Manual'):opt.text;b.setAttribute('aria-pressed',String(opt.value===select.value));
      b.onclick=e=>{e.preventDefault();select.value=opt.value;select.dispatchEvent(new Event('change'));render()};group.append(b);}
  }
  render();new MutationObserver(render).observe(select,{childList:true,attributes:true});
  return render;
}
