'use strict';
const pictureSkipWords=new Set(['a','an','and','about','for','from','in','me','of','on','or','photo','photos','picture','pictures','please','show','the','this','texture','textures','to','with','image','images']);
function pictureWords(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];}
function pictureSearchPlan(topic){
  const clean=String(topic||'').replace(/\s+/g,' ').trim().slice(0,160),hints=/\bkatanas?\b/i.test(clean)?['sword']:[];
  const core=pictureWords(clean).filter(word=>!pictureSkipWords.has(word));
  const phrase=clean.replace(/"/g,' ').replace(/\s+/g,' ').trim();
  return {topic:clean,hints,core,person:/\b(?:person|people|portrait|portraits|actor|actress|singer|artist|character)\b/i.test(clean),primaryQuery:['intitle:"'+phrase+'"',...hints,'filetype:bitmap'].join(' '),query:[clean,...hints,'filetype:bitmap'].join(' ')};
}
function pictureWordVariants(word){
  const variants=new Set([word]);
  if(word==='leaves')variants.add('leaf');else if(word==='leaf')variants.add('leaves');
  else if(/[^aeiou]ies$/.test(word))variants.add(word.slice(0,-3)+'y');
  else if(/(?:ches|shes|xes|zes|sses)$/.test(word))variants.add(word.slice(0,-2));
  else if(/[^s]s$/.test(word))variants.add(word.slice(0,-1));
  if(word==='katana')variants.add('sword');
  if(word==='sakura'){variants.add('cherry');variants.add('blossom');}
  if(word==='cherry'||word==='blossom')variants.add('sakura');
  return variants;
}
function pictureRelevance(page,plan){
  const info=page.imageinfo?.[0],meta=info?.extmetadata||{},title=String(page.title||'').replace(/^File:/,''),description=pictureText(meta.ImageDescription?.value),categories=(page.categories||[]).map(category=>String(category.title||'').replace(/^Category:/,'')).join(' ');
  const titleWords=new Set(pictureWords(title)),categoryWords=new Set(pictureWords(categories)),descriptionWords=new Set(pictureWords(description));
  const matches=(word,words)=>[...pictureWordVariants(word)].some(variant=>words.has(variant));
  const strongMatches=plan.core.filter(word=>matches(word,titleWords)||matches(word,categoryWords));
  const requiredMatches=plan.core.length>1?Math.ceil(plan.core.length*.6):plan.core.length;
  if(plan.core.length&&!strongMatches.length)return null;
  if(plan.core.length>1&&strongMatches.length<requiredMatches)return null;
  if(plan.hints.length&&!plan.hints.some(word=>matches(word,titleWords)||matches(word,categoryWords)))return null;
  let score=0;
  for(const word of plan.core)score+=matches(word,titleWords)?12:matches(word,categoryWords)?8:matches(word,descriptionWords)?1:0;
  for(const word of plan.hints)score+=matches(word,titleWords)?10:matches(word,categoryWords)?7:0;
  const people=/\b(?:people|portraits?|persons?|women|men|activists)\b/i.test(categories);
  if(people&&!plan.person)score-=6;
  if(plan.core.length>1&&strongMatches.length===plan.core.length)score+=4;
  return score-(Number(page.index)||0)/1000;
}
function rankPicturePages(pages,plan){
  return (pages||[]).map(page=>({page,score:pictureRelevance(page,plan)})).filter(item=>item.score!==null)
    .sort((a,b)=>b.score-a.score||(a.page.index||0)-(b.page.index||0)).slice(0,12).map(item=>item.page);
}
// Short-lived results only. Consent is checked before either lookup.
const pictureCache=new Map();
async function searchPicturePages(query){
  const cached=pictureCache.get(query);
  if(cached&&Date.now()-cached.at<120000)return cached.pages;
  const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',generator:'search',gsrsearch:query,gsrnamespace:'6',gsrlimit:'20',prop:'imageinfo|categories',iiprop:'url|size|mime|extmetadata',iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl|UsageTerms|ImageDescription',iiextmetadatalanguage:'en',iiurlwidth:'1600',cllimit:'10',clshow:'!hidden'});
  const response=await fetch('https://commons.wikimedia.org/w/api.php?'+params,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Image search is unavailable.');
  let data;try{data=await response.json();}catch{throw Error('Wikimedia image search returned an invalid response. Try again shortly.');}
  if(data.error){if(data.error.code==='cirrussearch-too-busy-error')throw Error('Wikimedia image search is busy right now. Try again in a moment.');throw Error('Wikimedia image search could not complete.');}
  const pages=data.query?.pages||[];
  if(pages.length){
    pictureCache.delete(query);
    if(pictureCache.size>=4)pictureCache.delete(pictureCache.keys().next().value);
    pictureCache.set(query,{pages,at:Date.now()});
  }
  return pages;
}
async function showPictures(topic,job=null){
  const id=++sequence;const current=()=>id===sequence&&(job===null||job===jobId);
  if(job===null){busy(true);turn('user',question.value.trim());question.value='';question.oninput();}
  try{
    launchTarget='Search Wikimedia Commons for pictures of '+topic;
    if((job===null&&!await consent('Open apps'))||!current())return;
    statusText('Finding pictures…');
    const plan=pictureSearchPlan(topic),isImage=page=>{
      const info=page.imageinfo?.[0];return /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(info?.thumburl||'')&&/^https:\/\/commons\.wikimedia\.org\//.test(info?.descriptionurl||'')&&/^image\//i.test(info?.mime||'');
    },pages=await searchPicturePages(plan.primaryQuery);if(!current())return;
    let matches=rankPicturePages(pages,plan).filter(isImage);
    if(!matches.length){const fallback=await searchPicturePages(plan.query);if(!current())return;matches=rankPicturePages(fallback,plan).filter(isImage);}
    if(!matches.length)throw Error('I couldn’t find a close picture match for “'+topic+'”. Try adding an object type, color, or style.');
    pill.dataset.gallery='';turn('assistant','Pictures of '+topic);const gallery=document.createElement('section'),slide=document.createElement('div'),preview=document.createElement('button'),img=new Image(),placeholder=document.createElement('span'),title=document.createElement('div'),footer=document.createElement('div'),actions=document.createElement('div'),save=document.createElement('button'),credit=document.createElement('button'),navigation=document.createElement('div'),count=document.createElement('span'),next=document.createElement('button');
    gallery.className='image-results';gallery.setAttribute('role','region');gallery.setAttribute('aria-label','Picture results for '+topic);
    slide.className='picture-slide';preview.className='picture-preview';preview.type='button';img.alt='';img.referrerPolicy='no-referrer';placeholder.className='picture-placeholder';placeholder.textContent='Preview unavailable';placeholder.hidden=true;preview.append(img,placeholder);
    title.className='picture-title';footer.className='picture-footer';actions.className='picture-actions';save.className='picture-credit picture-save';save.type='button';save.textContent='Save';save.title='Save this picture in Pictures with its source and license';credit.className='picture-credit';credit.type='button';credit.textContent='Source & license';actions.append(save,credit);
    navigation.className='picture-navigation';count.className='picture-count';count.setAttribute('aria-live','polite');next.className='picture-next';next.type='button';next.textContent='Another one';next.setAttribute('aria-label','Show another picture');navigation.append(count,next);footer.append(actions,navigation);slide.append(preview,title,footer);gallery.append(slide);
    const choices=matches.map(page=>{const info=page.imageinfo[0],name=page.title.replace(/^File:/,'').replace(/\.[^.]+$/,''),original=/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(info.url)?info.url:info.thumburl;return {...pictureChoice(page,info,name,topic),thumbnail:info.thumburl,original};});
    pictureChoices=choices;pictureUrls=choices.map(choice=>choice.original);activePhoto=null;activePictureGallery=gallery;
    let index=0;
    pictureView={gallery,topic,at:Date.now(),select(n){
      if(next.disabled)return {reply:'The picture is changing. Try again in a moment.'};
      if(n<0||n>=choices.length)return {reply:'There are only '+choices.length+' pictures here.'};
      index=n;renderChoice();
      requestAnimationFrame(()=>gallery.scrollIntoView({block:'nearest'}));
      return {reply:'Showing picture '+(index+1)+' of '+choices.length+'.'};
    },current:()=>index};
    function renderChoice(){
      const choice=choices[index];img.hidden=false;placeholder.hidden=true;img.src=choice.thumbnail;img.alt=choice.name;title.textContent=choice.name;count.textContent=(index+1)+' of '+choices.length;preview.title=choice.name+' · Toggle larger preview';preview.setAttribute('aria-label','Toggle larger preview of '+choice.name);preview.setAttribute('aria-expanded','false');
      preview.style?.removeProperty('height');
      preview.onclick=()=>{
        const expand=preview.getAttribute('aria-expanded')!=='true';
        preview.setAttribute('aria-expanded',String(expand));
        if(expand)preview.style.height='min(340px, 55vh)';
        else preview.style.removeProperty('height');
        gallery.scrollIntoView({block:'nearest'});
      };
      save.onclick=()=>savePicture(choice);credit.onclick=()=>runJob([plannedStep('navigate',choice.page)]);
      if(activePictureGallery===gallery){activePhoto=choice.original;pictureView.at=Date.now();}
    }
    img.onerror=()=>{img.hidden=true;placeholder.hidden=false;};img.onload=()=>{img.hidden=false;placeholder.hidden=true;};
    next.hidden=choices.length<2;
    next.onclick=()=>{
      if(next.disabled||choices.length<2)return;
      next.disabled=true;slide.classList.add('is-changing');
      window.setTimeout(()=>{index=(index+1)%choices.length;renderChoice();requestAnimationFrame(()=>{slide.classList.remove('is-changing');next.disabled=false;});},120);
    };
    renderChoice();byId('transcript').append(gallery);gallery.scrollIntoView({block:'end'});
  }catch(e){if(job!==null)throw e;if(current())turn('assistant',e.message||String(e));}
  finally{if(job===null&&id===sequence){busy(false);statusText(providerName());}}
}


let pictureView=null;
function pictureFollowup(text){
  const view=pictureView;
  if((typeof pendingJob!=='undefined'&&pendingJob)||!view||view.gallery!==activePictureGallery||view.gallery.isConnected===false||
     !pill.hasAttribute('data-gallery')||Date.now()-view.at>300000)return null;
  const words=text.toLowerCase().trim().replace(/[.!?]+$/,'');
  const pick=/^(?:(?:i (?:like|love|prefer)|show(?: me)?|choose) )?(?:the )?(first|second|third|last|next|another|previous) (?:one|image|photo|picture)$/.exec(words);
  if(pick){
    const count=pictureChoices.length,i=view.current();
    const positions={first:0,second:1,third:2,last:count-1,next:(i+1)%count,another:(i+1)%count,previous:(i+count-1)%count};
    return view.select(positions[pick[1]]);
  }
  const more=/^(?:(?:show|find)(?: me)? )?more (?:(?:pictures|photos|images) )?like (?:this|that|it)(?: one)?(?:,? but (darker|lighter|brighter|red|blue|green|black|white|realistic|cartoon|vintage))?$/.exec(words);
  if(!more)return null;
  if(!more[1])return pictureChoices.length>1?view.select((view.current()+1)%pictureChoices.length):{reply:'I only found one match. What color or style should I try?'};
  const style=({darker:'dark',lighter:'light',brighter:'bright'})[more[1]]||more[1];
  return {windowStep:plannedStep('pictures',style+' '+view.topic)};
}
let pictureChoices=[];
let activePictureGallery=null;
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
