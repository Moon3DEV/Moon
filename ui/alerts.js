'use strict';
const alertKey='sophia-alert-settings.v1',alertHistoryKey='sophia-alert-deliveries.v1',downloadStateKey='sophia-alert-downloads.v1';
const alertKinds=['battery','download','task','timer','reminder','approval'];
// Timers and reminders are something the user asked for, so they show unless turned off. The rest is opt-in.
function alertDefaults(){return {enabled:Object.fromEntries(alertKinds.map(k=>[k,k==='timer'||k==='reminder'])),threshold:10,quietStart:'',quietEnd:'',sound:false,muteUntil:0};}
function insideQuietHours(now,start,end){
  if(!start||!end||start===end)return false;const parse=s=>{const m=/^(\d\d):(\d\d)$/.exec(s);return m?Number(m[1])*60+Number(m[2]):null;};
  const a=parse(start),b=parse(end);if(a===null||b===null||a===b)return false;const d=new Date(now),at=d.getHours()*60+d.getMinutes();return a<b?at>=a&&at<b:at>=a||at<b;
}
function shouldDeliverAlert(config,type,now=Date.now(),urgent=false){
  if(!alertKinds.includes(type)||!config?.enabled?.[type])return false;
  if(!urgent&&Number(config.muteUntil)>now)return false;
  return urgent||!insideQuietHours(now,config.quietStart,config.quietEnd);
}
function alertDelivery(config,type,history,now=Date.now(),urgent=false,limit=6,groupMs=120000){
  if(!shouldDeliverAlert(config,type,now,urgent))return {deliver:false,history:Array.isArray(history)?history:[],groupCount:0};
  const recent=(Array.isArray(history)?history:[]).filter(row=>row&&Number.isFinite(row.at)&&now-row.at<3600000);
  if(recent.length>=limit)return {deliver:false,history:recent,groupCount:0};
  const groupCount=recent.filter(row=>row.type===type&&now-row.at<groupMs).length;
  return {deliver:true,groupCount,history:[...recent,{type,at:now}].slice(-20)};
}
function muteThroughMidnight(now=Date.now()) { const end=new Date(now);end.setHours(24,0,0,0);return end.getTime(); }
function stableDownloadChanges(previous,current){
  const old=previous||{},next={...(previous||{})},ready=[];
  for(const item of current||[]){const key=String(item.name||'').toLowerCase(),prior=old[key];if(!key)continue;
    const same=prior&&prior.size===item.size&&prior.modified===item.modified;const count=same?(prior.stable||0)+1:1;
    next[key]={size:item.size,modified:item.modified,stable:count,name:item.name};
    if(count>=2&&(!prior?.alerted)&&(item.modified||0)>0)ready.push(item);
    if(prior?.alerted)next[key].alerted=true;
    if(ready.some(row=>row.name===item.name))next[key].alerted=true;
  }
  return {state:Object.fromEntries(Object.entries(next).slice(-200)),ready};
}
if(typeof window!=='undefined')window.sophiaAlertTools={alertKinds,alertDefaults,insideQuietHours,shouldDeliverAlert,alertDelivery,muteThroughMidnight,stableDownloadChanges};
if(typeof document!=='undefined'){
  const $=id=>document.getElementById(id);let cfg;
  try{cfg={...alertDefaults(),...JSON.parse(localStorage.getItem(alertKey)||'{}')};cfg.enabled={...alertDefaults().enabled,...(cfg.enabled||{})};}catch{cfg=alertDefaults();}
  function persist(){localStorage.setItem(alertKey,JSON.stringify(cfg));}
  const fields={battery:'alert-battery',download:'alert-download',task:'alert-task',timer:'alert-timer',reminder:'alert-reminder',approval:'alert-approval'};
  for(const [type,id] of Object.entries(fields)){const el=$(id);el.checked=!!cfg.enabled[type];el.addEventListener('change',()=>{cfg.enabled[type]=el.checked;persist();startPolling();});}
  const threshold=$('alert-battery-threshold'),quietStart=$('alert-quiet-start'),quietEnd=$('alert-quiet-end'),sound=$('alert-sound');
  threshold.value=String(cfg.threshold||10);quietStart.value=cfg.quietStart||'';quietEnd.value=cfg.quietEnd||'';sound.checked=!!cfg.sound;
  threshold.onchange=()=>{cfg.threshold=Number(threshold.value)||10;persist();};quietStart.onchange=()=>{cfg.quietStart=quietStart.value;persist();};quietEnd.onchange=()=>{cfg.quietEnd=quietEnd.value;persist();};sound.onchange=()=>{cfg.sound=sound.checked;persist();};
  function muteToday(){cfg.muteUntil=muteThroughMidnight();persist();return cfg.muteUntil;}
  function snooze(ms=3600000){cfg.muteUntil=Date.now()+Math.max(60000,Math.min(ms,86400000));persist();return cfg.muteUntil;}
  function disableType(type){if(!fields[type])return;cfg.enabled[type]=false;$(fields[type]).checked=false;persist();statusText(type+' alerts turned off.');}
  $('alert-mute-today').onclick=()=>{muteToday();statusText('Alerts muted until midnight.');};$('alert-snooze').onclick=()=>{snooze();statusText('Alerts snoozed for one hour.');};$('alert-unmute').onclick=()=>{cfg.muteUntil=0;persist();statusText('Alerts are unmuted.');};
  function playChime(){if(!cfg.sound)return;try{const Audio=window.AudioContext||window.webkitAudioContext,ctx=new Audio();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=660;gain.gain.setValueAtTime(.035,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.11);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.12);osc.onended=()=>ctx.close();}catch{}}
  async function notify(type,title,detail,urgent=false,options={}){
    if(!shouldDeliverAlert(cfg,type,Date.now(),urgent))return false;
    if(!urgent&&!options.showDuringFullscreen){const full=await native('fullscreen_active').catch(()=>false);if(full)return false;}
    let old=[];try{old=JSON.parse(localStorage.getItem(alertHistoryKey)||'[]');}catch{}
    const now=Date.now(),delivery=alertDelivery(cfg,type,old,now,urgent);
    if(!delivery.deliver)return false;
    localStorage.setItem(alertHistoryKey,JSON.stringify(delivery.history));
    toast(title+(delivery.groupCount?` · ${delivery.groupCount+1} alerts`:''),detail,type);playChime();return true;
  }
  async function pollSystem(){
    if(!cfg.enabled.battery&&!cfg.enabled.download)return;
    try{
      const state=await native('alert_snapshot');
      if(cfg.enabled.battery&&Number.isInteger(state?.battery?.percent)){
        const low=state.battery.percent<=cfg.threshold,was=localStorage.getItem('sophia-battery-low')==='true';
        if(low&&!was)void notify('battery','Low battery',`Battery is at ${state.battery.percent}%. Connect power when you can.`,state.battery.percent<=5);
        if(low)localStorage.setItem('sophia-battery-low','true');else if(state.battery.percent>=cfg.threshold+5)localStorage.removeItem('sophia-battery-low');
      }
      if(cfg.enabled.download){
        const previous=JSON.parse(localStorage.getItem(downloadStateKey)||'null'),current=state?.downloads||[];
        if(!previous){localStorage.setItem(downloadStateKey,JSON.stringify(Object.fromEntries(current.map(x=>[String(x.name).toLowerCase(),{...x,stable:1,alerted:true}]))));return;}
        const changes=stableDownloadChanges(previous,current);localStorage.setItem(downloadStateKey,JSON.stringify(changes.state));
        for(const file of changes.ready)void notify('download','Download finished',file.name+' is in your Downloads folder.');
      }
    }catch(error){statusText('System alerts unavailable · '+String(error?.message||error));}
  }
  let alertPoll=0;const startPolling=()=>{clearInterval(alertPoll);if(cfg.enabled.battery||cfg.enabled.download){void pollSystem();alertPoll=setInterval(pollSystem,20000);}};startPolling();
  window.sophiaAlerts={notify,snooze,disableType, muteToday,unmute:()=>{cfg.muteUntil=0;persist();},control(text){
    if(/^(?:mute|turn off|disable) (?:all )?alerts(?: for today| today)?$/i.test(text)){muteToday();return 'Alerts are muted until midnight.';}
    if(/^(?:snooze|mute) alerts? (?:for )?(?:one|1) hour$/i.test(text)){snooze();return 'Alerts are snoozed for one hour.';}
    if(/^(?:unmute|turn on|enable) alerts?$/i.test(text)){cfg.muteUntil=0;persist();return 'Alerts are unmuted.';}
    return null;
  },getSettings:()=>JSON.parse(JSON.stringify(cfg))};
}
