document.title=ASSISTANT_NAME;
for (const el of document.querySelectorAll('body *')) {
  for (const attr of ['aria-label','placeholder','title']) {
    if(el.hasAttribute(attr)) el.setAttribute(attr,el.getAttribute(attr).replaceAll('{name}',ASSISTANT_NAME));
  }
  for(const child of el.childNodes) if(child.nodeType===3 && child.data.includes('{name}')) child.data=child.data.replaceAll('{name}',ASSISTANT_NAME);
}
window.moonPersonality={introduction:"What’s on your mind?"};
