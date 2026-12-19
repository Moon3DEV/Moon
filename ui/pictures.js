'use strict';
async function showPictures(topic,job=null){
  const id=++sequence;const current=()=>id===sequence&&(job===null||job===jobId);
  if(job===null){busy(true);turn('user',question.value.trim());question.value='';question.oninput();}
  try{
    launchTarget='Search Wikimedia Commons for pictures of '+topic;
    if((job===null&&!await consent('Open apps'))||!current())return;
    statusText('Finding pictures…');
    const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',generator:'search',gsrsearch:topic,gsrnamespace:'6',gsrlimit:'5',prop:'imageinfo',iiprop:'url|size|mime|extmetadata',iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl|UsageTerms',iiextmetadatalanguage:'en',iiurlwidth:'1600'});
    const response=await fetch('https://commons.wikimedia.org/w/api.php?'+params,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Image search is unavailable.');
    const data=await response.json();if(!current())return;
    const matches=(data.query?.pages||[]).sort((a,b)=>a.index-b.index).filter(p=>/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(p.imageinfo?.[0]?.thumburl)&&p.imageinfo[0].descriptionurl?.startsWith('https://commons.wikimedia.org/')).slice(0,3);
    if(!matches.length)throw Error('I couldn’t find a picture for “'+topic+'”.');
    pill.dataset.gallery='';turn('assistant','Pictures of '+topic);const gallery=document.createElement('div');gallery.className='image-results';
    pictureUrls=[];pictureChoices=[];activePhoto=null;
    for(const p of matches){
      const info=p.imageinfo[0],button=document.createElement('button'),img=new Image(),name=p.title.replace(/^File:/,'').replace(/\.[^.]+$/,'');
      img.alt=name;img.referrerPolicy='no-referrer';img.src=info.thumburl;button.title=name+' · Open full resolution';
      const original=/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(info.url)?info.url:info.thumburl;pictureUrls.push(original);
      const choice=pictureChoice(p,info,name,topic);pictureChoices.push(choice);if(matches.length===1)activePhoto=original;
      button.append(img,document.createTextNode(name));button.onclick=()=>{activePhoto=original;runJob([plannedStep('navigate',original)]);};
      const item=document.createElement('div'),credit=document.createElement('button'),save=document.createElement('button'),actions=document.createElement('div');credit.className='picture-credit';credit.textContent='Source & license';credit.onclick=()=>runJob([plannedStep('navigate',info.descriptionurl)]);
      save.className='picture-credit picture-save';save.textContent='Save';save.title='Save this picture in Pictures with its source and license';save.onclick=()=>savePicture(choice);actions.className='picture-actions';actions.append(save,credit);item.append(button,actions);gallery.append(item);
    }
    byId('transcript').append(gallery);gallery.scrollIntoView({block:'nearest'});
  }catch(e){if(job!==null)throw e;if(current())turn('assistant',e.message||String(e));}
  finally{if(job===null&&id===sequence){busy(false);statusText(providerName());}}
}


let pictureChoices=[];
const pictureSaveTypes=['image/jpeg','image/png','image/gif','image/webp'];
function pictureText(html){const box=document.createElement('template');box.innerHTML=String(html||'');return box.content.textContent.replace(/\s+/g,' ').trim().slice(0,400);}
// Saves the full picture when Moon can store it as it is, otherwise the 1600 px copy.
function pictureChoice(page,info,name,topic){
  const meta=info.extmetadata||{},full=pictureSaveTypes.includes(info.mime)&&info.size>0&&info.size<=40*1024*1024&&/^https:\/\/upload\.wikimedia\.org\//.test(info.url);
  return {name,topic,file:full?info.url:info.thumburl,page:info.descriptionurl,author:pictureText(meta.Artist?.value),license:pictureText(meta.LicenseShortName?.value||meta.UsageTerms?.value),licenseUrl:pictureText(meta.LicenseUrl?.value)};
}
function pictureFromRequest(text){
  if(!pill.hasAttribute('data-gallery')||!pictureChoices.length)return null;
  let command=String(text||'').trim(),liked='';
  const likedThenSave=/^(?:(?:yes|yeah|yep|okay|ok(?:ay)?|sure|alright)[,.\s]+)*(?:i (?:like|love) (?:the )?(first|second|third|1st|2nd|3rd|last|this|that) (?:one|picture|photo|image)[,;:.!?\s]+)(.+)$/i.exec(command);
  if(likedThenSave){liked=likedThenSave[1].toLowerCase();command=likedThenSave[2];}
  if(typeof requestBody==='function')command=requestBody(command);
  const m=/^(?:(?:please|okay|ok|now)[, ]+)?(?:download|save|keep)(?: (?:it|this|that|this one|that one|(?:the |this |that )?(?:(first|second|third|1st|2nd|3rd|last) )?(?:one|picture|photo|image)(?: (?:number )?([1-3]))?))?(?: (?:for me|to my pc|to my computer|on my pc|on my computer))?(?:,? please)?$/i.exec(command.trim().replace(/[\s,.!?]+$/,''));
  if(!m)return null;
  const words={first:1,'1st':1,second:2,'2nd':2,third:3,'3rd':3,last:pictureChoices.length},ordinal=liked&&liked!=='this'&&liked!=='that'?liked:m[1],n=ordinal?words[ordinal]:Number(m[2]||0);
  if(n)return pictureChoices[n-1]||{error:'There are only '+pictureChoices.length+' pictures.'};
  const active=pictureChoices.find((c,i)=>pictureUrls[i]===activePhoto);
  return active||(pictureChoices.length===1?pictureChoices[0]:{error:'Which one? Say “save the second picture”, or click Save under it.'});
}
async function savePicture(choice){
  if(window.sophiaBusy){turn('assistant','Wait until I finish this task, then save the picture.');return;}
  busy(true);statusText('Saving the picture…');
  try{
    const prompt='Save this picture?',detail='“'+choice.name+'” goes in Pictures › Moon › '+choice.topic+', with a text file that keeps its source and license.';
    if(!await consent('Open apps',detail,prompt))return;
    const saved=await native('save_picture',{url:choice.file,title:choice.name,topic:choice.topic,page:choice.page,author:choice.author,license:choice.license,licenseUrl:choice.licenseUrl,saved:new Date().toISOString().slice(0,10),confirmed:true});
    turn('assistant','Saved “'+choice.name+'” in '+saved.shown+', with its source and license'+(choice.license?' ('+choice.license+')':'')+'.');
    window.sophieFace?.set?.({mood:'happy'});
  }catch(e){turn('assistant',e?.message||String(e));}
  finally{busy(false);statusText(providerName());}
}
