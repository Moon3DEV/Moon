// Saving a picture: which file is saved, what the chat understands, and what reaches Moon.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../ui/pictures.js'),'utf8');

function element(tag){
  const el={tagName:tag,children:[],attributes:{},dataset:{},className:'',textContent:'',
    append(...items){this.children.push(...items);},scrollIntoView(){},
    hasAttribute(n){return n in this.attributes;},setAttribute(n,v){this.attributes[n]=String(v);},removeAttribute(n){delete this.attributes[n];}};
  if(tag==='template')Object.defineProperty(el,'innerHTML',{set(html){el.content={textContent:html.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&')};}});
  return el;
}

function load(){
  const said=[],calls=[],consents=[],transcript=element('div'),pill=element('div');
  Object.defineProperty(pill.dataset,'gallery',{set(v){pill.attributes['data-gallery']=v;},get(){return pill.attributes['data-gallery'];},configurable:true});
  const ctx={
    console,URLSearchParams,AbortSignal,Date,Number,String,Error,Image:function(){return element('img');},
    document:{createElement:element,createTextNode:t=>({text:t})},
    window:{},pill,sequence:0,jobId:null,launchTarget:'',question:{value:'',oninput(){}},
    activePhoto:null,pictureUrls:[],
    byId:id=>id==='transcript'?transcript:element('div'),
    busy(on){ctx.window.sophiaBusy=on;},statusText(){},providerName:()=>'Groq',
    turn:(who,words)=>said.push([who,words]),
    consent:async(kind,detail,prompt)=>{consents.push({kind,detail,prompt});return ctx.allow;},allow:true,
    native:async(cmd,args)=>{calls.push([cmd,args]);return {shown:'Pictures\\Moon\\'+args.topic};},
    plannedStep:(op,target)=>({op,target}),runJob:async()=>{},
  };
  vm.createContext(ctx);
  vm.runInContext(source.replace(/^'use strict';/,'')+';this.pictureChoices=()=>pictureChoices;this.setChoices=v=>{pictureChoices=v;};',ctx);
  return {ctx,said,calls,consents,transcript};
}

const page=(n,info)=>({index:n,title:'File:Picture '+n+'.jpg',imageinfo:[{
  url:'https://upload.wikimedia.org/wikipedia/commons/a/ab/Picture_'+n+'.jpg',
  thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Picture_'+n+'.jpg/1600px-Picture_'+n+'.jpg',
  descriptionurl:'https://commons.wikimedia.org/wiki/File:Picture_'+n+'.jpg',mime:'image/jpeg',size:2e6,
  extmetadata:{Artist:{value:'<a href="//commons.wikimedia.org/wiki/User:Jane">Jane &amp; Co</a>'},LicenseShortName:{value:'CC BY-SA 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0'}},...info}]});

(async()=>{
  // The full file when Moon can store it, otherwise the 1600 px copy.
  {
    const {ctx}=load();
    const full=ctx.pictureChoice(page(1).title,page(1).imageinfo[0],'Picture 1','cats');
    assert.equal(full.file,page(1).imageinfo[0].url);
    assert.equal(full.author,'Jane & Co');
    assert.equal(full.license,'CC BY-SA 4.0');
    assert.equal(full.page,'https://commons.wikimedia.org/wiki/File:Picture_1.jpg');
    for(const info of [{mime:'image/svg+xml'},{mime:'image/tiff'},{size:90e6},{size:0}]){
      const p=page(2,info).imageinfo[0];
      assert.equal(ctx.pictureChoice('',p,'Picture 2','cats').file,p.thumburl,JSON.stringify(info));
    }
    const terms=page(3,{extmetadata:{UsageTerms:{value:'Public domain'}}}).imageinfo[0];
    assert.equal(ctx.pictureChoice('',terms,'Picture 3','cats').license,'Public domain');
  }

  // The gallery shows one relevant picture at a time, with Save and source controls.
  {
    const {ctx,transcript}=load();let asked='';
    const pages=[1,2,3].map(n=>({...page(n),title:'File:Red panda '+n+'.jpg',categories:[{title:'Category:Red pandas'}]}));
    ctx.fetch=async url=>{asked=url;return {ok:true,json:async()=>({query:{pages}})};};
    ctx.jobId=null;await ctx.showPictures('red pandas');
    assert.match(asked,/iiprop=url%7Csize%7Cmime%7Cextmetadata/);
    assert.match(asked,/iiextmetadatafilter=Artist%7CLicenseShortName%7CLicenseUrl%7CUsageTerms/);
    assert.match(asked,/gsrlimit=20/);
    const gallery=transcript.children.at(-1),slide=gallery.children[0];
    assert.equal(gallery.children.length,1,'only the current picture is shown');
    assert.equal(slide.className,'picture-slide');
    assert.equal(slide.children[1].textContent,'Red panda 1');
    const row=slide.children[2].children[0];
    assert.equal(row.className,'picture-actions');
    assert.deepEqual(row.children.map(b=>b.textContent),['Save','Source & license']);
    assert.equal(ctx.pictureChoices().length,3);
    assert.equal(ctx.pictureChoices()[1].topic,'red pandas');
  }

  // What the chat understands.
  {
    const {ctx}=load();
    assert.equal(ctx.pictureFromRequest('download it'),null,'no gallery, no picture');
    const choices=[1,2,3].map(n=>({name:'Picture '+n,file:'f'+n}));
    ctx.setChoices(choices);ctx.pictureUrls=['f1','f2','f3'];ctx.pill.setAttribute('data-gallery','');
    assert.equal(ctx.pictureFromRequest('save the second picture').name,'Picture 2');
    assert.equal(ctx.pictureFromRequest('Download picture 3').name,'Picture 3');
    assert.equal(ctx.pictureFromRequest('save the last one please').name,'Picture 3');
    assert.equal(ctx.pictureFromRequest('Save the second picture,').name,'Picture 2','requestBody leaves a comma before please');
    assert.equal(ctx.pictureFromRequest('download picture 1!').name,'Picture 1');
    assert.equal(ctx.pictureFromRequest('keep the 1st photo').name,'Picture 1');
    assert.match(ctx.pictureFromRequest('download it').error,/Which one/);
    ctx.activePhoto='f2';
    assert.equal(ctx.pictureFromRequest('download it').name,'Picture 2');
    assert.equal(ctx.pictureFromRequest('ok, save this one to my pc').name,'Picture 2');
    for(const other of ['download spotify','save my work','download the second episode','save it as a pdf'])
      assert.equal(ctx.pictureFromRequest(other),null,other);
    ctx.setChoices([choices[0]]);ctx.activePhoto=null;
    assert.equal(ctx.pictureFromRequest('save it').name,'Picture 1');
  }

  // Saving asks first and sends the source and license with the picture.
  {
    const {ctx,said,calls,consents}=load();
    const choice={name:'Picture 1',topic:'cats',file:'https://upload.wikimedia.org/wikipedia/commons/a/ab/Picture_1.jpg',page:'https://commons.wikimedia.org/wiki/File:Picture_1.jpg',author:'Jane',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0'};
    ctx.allow=false;await ctx.savePicture(choice);
    assert.equal(calls.length,0,'nothing is saved after No');
    assert.equal(consents[0].kind,'Open apps');assert.equal(consents[0].prompt,'Save this picture?');
    assert.match(consents[0].detail,/Pictures › Moon › cats/);
    ctx.allow=true;await ctx.savePicture(choice);
    assert.equal(calls.length,1);
    const [cmd,args]=calls[0];
    assert.equal(cmd,'save_picture');
    assert.deepEqual({...args,saved:undefined},{url:choice.file,title:'Picture 1',topic:'cats',page:choice.page,author:'Jane',license:'CC BY 4.0',licenseUrl:choice.licenseUrl,saved:undefined,confirmed:true});
    assert.match(args.saved,/^\d{4}-\d{2}-\d{2}$/);
    assert.match(said.at(-1)[1],/Saved “Picture 1” in Pictures\\Moon\\cats, with its source and license \(CC BY 4.0\)/);
    assert.equal(ctx.window.sophiaBusy,false);
    ctx.native=async()=>{throw Error('Moon only saves pictures from Wikimedia Commons.');};
    await ctx.savePicture(choice);
    assert.equal(said.at(-1)[1],'Moon only saves pictures from Wikimedia Commons.');
    ctx.window.sophiaBusy=true;await ctx.savePicture(choice);
    assert.match(said.at(-1)[1],/Wait until I finish/);
  }

  // The chat checks for a picture request before anything else routes it.
  {
    const requests=fs.readFileSync(path.join(__dirname,'../ui/requests.js'),'utf8');
    assert.ok(requests.indexOf('pictureFromRequest(text)')<requests.indexOf('decideRequest(text,raw,command)'));
    assert.match(fs.readFileSync(path.join(__dirname,'../ui/sophia.js'),'utf8'),/async function consent\(kind,detail,prompt\)/);
  }
  console.log('Picture saving tests passed.');
})().catch(e=>{console.error(e);process.exit(1);});
