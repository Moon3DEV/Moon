'use strict';

// Shared, evidence-only checks. No screenshot of video content is used here.
function verifyObservation(before,after,action,scope={}){
  const checks=[];
  const add=(name,ok,detail)=>checks.push({name,ok:!!ok,detail});
  add('window_present',!!(after?.title||after?.process),after?.title||after?.process||'No bound window');
  if(after&&Object.hasOwn(after,'foreground'))add('window_front',after.foreground===true,after.foreground===true?'Bound window is in front':'Bound window is not in front');
  if(before&&after){
    add('url_changed',!!after.url&&after.url!==before.url,after.url||'URL unavailable');
    add('title_changed',!!after.title&&after.title!==before.title,after.title||'Window title unavailable');
    const oldControls=JSON.stringify(before.controls||[]),newControls=JSON.stringify(after.controls||[]);
    add('ui_changed',newControls!==oldControls,'UI Automation controls '+(newControls!==oldControls?'changed':'unchanged'));
    const oldText=String(before.pageText||''),newText=String(after.pageText||'');
    add('text_changed',newText!==oldText,'Visible page text '+(newText!==oldText?'changed':'unchanged'));
    // The playback clock advances even if an unrelated input did nothing.
    const mediaState=view=>JSON.stringify(view.video||view.playback||[],(key,value)=>key==='position'?undefined:value);
    const oldVideo=mediaState(before),newVideo=mediaState(after);
    add('media_changed',newVideo!==oldVideo,'Media state '+(newVideo!==oldVideo?'changed':'unchanged'));
    add('visual_changed',!!after.image&&after.image!==before.image,'Bound-window image '+(after.image&&after.image!==before.image?'changed':'unchanged'));
  }
  const text=[after?.pageText||'',...(after?.controls||[]).map(c=>c.name||'')].join('\n').toLowerCase();
  const wanted=String(action?.expected||action?.arguments?.name||'').toLowerCase().trim();
  add('target_or_text_present',!!wanted&&text.includes(wanted),wanted?'Exact requested text is '+(text.includes(wanted)?'visible':'not visible'):'No named text was requested');
  const videos=[...(Array.isArray(after?.video)?after.video:[]),...(after?.playback?[after.playback]:[])];
  if(videos.length)add('media_playing',videos.some(v=>v.playing===true||v.paused===false),videos.some(v=>v.playing===true||v.paused===false)?'At least one media item reports playing':'Media is paused or state unknown');
  const changed=checks.some(c=>['url_changed','title_changed','ui_changed','text_changed','media_changed','visual_changed'].includes(c.name)&&c.ok);
  // A changing frame or advancing playback clock cannot confirm a pause.
  const expected=String(action?.expected||'');
  // A blinking cursor elsewhere or a playing video cannot prove search focus.
  if(/^(?:search(?: (?:field|box|bar))? focused|focus search(?: field)?)\.?$/i.test(expected)){
    const focused=(after?.controls||[]).filter(c=>c.focused);
    const ok=focused.length===1&&(!focused[0].role||/^(?:ControlType\.)?(Edit|SearchBox|ComboBox)$/i.test(focused[0].role))&&/^search(?: (?:field|box|bar))?$/i.test(focused[0].name)&&
      after.foreground!==false&&before?.window===after.window;
    add('search_focus',ok,'Expected focus on the search control');
    return {verified:ok,checks};
  }
  const wantsPause=/\b(?:paused|playback stopped)\b/i.test(expected)||/^pause(?:\s|$)/i.test(scope.goal||'');
  const wantsPlay=/\b(?:playing|playback (?:started|resumed))\b/i.test(expected)||/^(?:resume|unpause)(?:\s|$)/i.test(scope.goal||'');
  if((wantsPause||wantsPlay)&&videos.length){
    const sources=after.playback?[after.playback]:videos;
    const matches=sources.every(v=>wantsPause?
      (v.playing===false||v.paused===true)&&v.playing!==true&&v.paused!==false:
      (v.playing===true||v.paused===false)&&v.playing!==false&&v.paused!==true);
    add('requested_playback_state',matches,wantsPause?'Expected paused playback':'Expected active playback');
    return {verified:matches,checks};
  }
  const asksPlayback=/\b(?:play|playing|resume)\b/i.test(String(action?.expected||'')+' '+String(scope.goal||''));
  const positive=checks.some(c=>c.ok&&c.name==='target_or_text_present')||(asksPlayback&&checks.some(c=>c.ok&&c.name==='media_playing'));
  return {verified:!!after&&(changed||positive),checks};
}
function verifyNamedState(kind,expected,state={}){
  const value=String(expected||'').toLowerCase();
  if(kind==='url_matches')return /https?:\/\//i.test(value)?String(state.url||'').toLowerCase().includes(value):String(state.url||'').toLowerCase().includes(value);
  if(kind==='title_matches')return String(state.title||'').toLowerCase().includes(value);
  if(kind==='window_front')return state.foreground===true||state.isForeground===true||state.front===true;
  if(kind==='process_present')return !!state.process;
  if(kind==='media_title')return String(state.media?.title||state.playback?.title||(state.video||[])[0]?.title||'').toLowerCase().includes(value);
  if(kind==='media_playing')return state.media?.playing===true||state.playback?.playing===true||(state.video||[]).some(v=>v.playing===true||v.paused===false);
  if(kind==='ui_present')return (state.controls||[]).some(c=>String(c.name).toLowerCase().includes(value));
  if(kind==='ui_absent')return !(state.controls||[]).some(c=>String(c.name).toLowerCase().includes(value));
  if(kind==='text_visible')return String(state.pageText||'').toLowerCase().includes(value);
  if(kind==='file_exists')return (state.files||[]).some(f=>String(f.path||f).toLowerCase()===value);
  return false;
}
