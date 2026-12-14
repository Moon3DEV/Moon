'use strict';
const assert=require('node:assert/strict');
const {createMusicSearch,ytdlpPreferenceKey}=require('../ui/music-search.js');

(async()=>{
  const values=new Map(),calls=[];
  const storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
  const search=createMusicSearch(storage,async(...args)=>{calls.push(args);return {items:[]};});
  assert.equal(search.enabled(),false,'yt-dlp starts off by default.');
  assert.deepEqual(await search.search('jane'),{items:[],skipped:true});
  assert.equal(calls.length,0,'Disabled search does not execute the native tool.');
  search.saveEnabled(true);assert.equal(storage.getItem(ytdlpPreferenceKey),'true');
  await search.search('jane music',8);
  assert.deepEqual(calls[0],['youtube_dlp_search',{query:'jane music',limit:8,enabled:true}]);
  await search.update();assert.equal(calls[1][0],'youtube_dlp_update','Updates are explicit calls only.');
  console.log('Verified yt-dlp is off by default, disabled search is never invoked, enabled search passes metadata-only arguments, and updates are explicit.');
})().catch(error=>{console.error(error);process.exitCode=1;});
