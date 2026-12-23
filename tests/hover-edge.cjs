'use strict';
// The card under the mouse follows the edge: upright on the left or right, level at the top or bottom, and in a
// corner whichever arm of the island is pointed at.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../ui/island.js'),'utf8').replace(/\r\n/g,'\n');
const rule=source.match(/function hoverStands\(\)\{[\s\S]*?\n\}/)?.[0];
assert.ok(rule,'ui/island.js decides which way the hover card stands');
const size=[212,172],page=[400,360];
function stands(dock,at){
  const right=dock.endsWith('right'),up=dock.startsWith('bottom');
  const left=right?page[0]-4-size[0]:4,top=up?page[1]-4-size[1]:4;
  const box={left,top,right:left+size[0],bottom:top+size[1]};
  // at is [across, down] from the corner itself.
  const hoverAt=at&&[right?box.right-at[0]:box.left+at[0],up?box.bottom-at[1]:box.top+at[1]];
  return vm.runInNewContext(rule+';hoverStands()',{hoverAt,islandDock:()=>dock,islandUp:()=>up,
    islandSide:()=>dock==='left'||dock==='right',pill:{getBoundingClientRect:()=>box}});
}
for(const dock of ['left','right'])for(const at of [null,[20,100],[50,10]])assert.equal(stands(dock,at),true,dock);
for(const dock of ['top','bottom'])for(const at of [null,[20,100],[50,10]])assert.equal(stands(dock,at),false,dock);
for(const dock of ['top-left','top-right','bottom-left','bottom-right']){
  assert.equal(stands(dock,[25,140]),true,dock+': the arm down the side');
  assert.equal(stands(dock,[180,25]),false,dock+': the arm along the edge');
  assert.equal(stands(dock,null),false,dock+': opened without the mouse');
}
// Both cards use the rule, and it is asked before the page opens, while the island still has its resting shape.
assert.equal(source.match(/const stands=hoverStands\(\);\n\s*openFrame\(/g)?.length,2);
console.log('The hover card follows the edge or the arm being pointed at');
