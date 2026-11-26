'use strict';
async function showPictures(topic,job=null){
  const id=++sequence;const current=()=>id===sequence&&(job===null||job===jobId);
  if(job===null){busy(true);turn('user',question.value.trim());question.value='';question.oninput();}
  try{
    launchTarget='Search Wikimedia Commons for pictures of '+topic;
    if((job===null&&!await consent('Open apps'))||!current())return;
    statusText('Finding pictures…');
    const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',generator:'search',gsrsearch:topic,gsrnamespace:'6',gsrlimit:'5',prop:'imageinfo',iiprop:'url',iiurlwidth:'1600'});
    const response=await fetch('https://commons.wikimedia.org/w/api.php?'+params,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Image search is unavailable.');
    const data=await response.json();if(!current())return;
    const matches=(data.query?.pages||[]).sort((a,b)=>a.index-b.index).filter(p=>/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(p.imageinfo?.[0]?.thumburl)&&p.imageinfo[0].descriptionurl?.startsWith('https://commons.wikimedia.org/')).slice(0,3);
    if(!matches.length)throw Error('I couldn’t find a picture for “'+topic+'”.');
    pill.dataset.gallery='';turn('assistant','Pictures of '+topic);const gallery=document.createElement('div');gallery.className='image-results';
    pictureUrls=[];activePhoto=null;
    for(const p of matches){
      const info=p.imageinfo[0],button=document.createElement('button'),img=new Image(),name=p.title.replace(/^File:/,'').replace(/\.[^.]+$/,'');
      img.alt=name;img.referrerPolicy='no-referrer';img.src=info.thumburl;button.title=name+' · Open full resolution';
      const original=/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(info.url)?info.url:info.thumburl;pictureUrls.push(original);if(matches.length===1)activePhoto=original;
      button.append(img,document.createTextNode(name));button.onclick=()=>{activePhoto=original;runJob([plannedStep('navigate',original)]);};
      const item=document.createElement('div'),credit=document.createElement('button');credit.className='picture-credit';credit.textContent='Source & license';credit.onclick=()=>runJob([plannedStep('navigate',info.descriptionurl)]);item.append(button,credit);gallery.append(item);
    }
    byId('transcript').append(gallery);gallery.scrollIntoView({block:'nearest'});
  }catch(e){if(job!==null)throw e;if(current())turn('assistant',e.message||String(e));}
  finally{if(job===null&&id===sequence){busy(false);statusText(providerName());}}
}

