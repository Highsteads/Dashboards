// Filename: test_heating_history.mjs
// Description: Real heating plot transformations: sparse changes, unknowns and clocks.
// Author: CliveS & Codex GPT-6
// Date: 26-10-2026
// Version: 1.0
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync(new URL('../Dashboards.indigoPlugin/Contents/Resources/static/pages/heating-history.js',import.meta.url),'utf8');
const box = {Date,Number,Set}; vm.createContext(box); vm.runInContext(source,box);
const plot=box.HeatingHistory.plot;
const p=(t,v)=>({t,v});
const d={start:1000,end:2000,gapSeconds:300,series:{temperatureinput1:[p(900,18),p(1500,19)],temperatureseenepoch:[p(900,900),p(1100,1100),p(1500,1500),p(1800,1800)],setpointheat:[p(800,12),p(1100,22),p(1110,12)],hvacheaterison:[p(800,0),p(1100,1),p(1110,0)]}};
const v=plot(d);
assert.equal(v.temperature[0].y,18);
assert.equal(v.calling,10,'a ten second call must remain ten seconds');
assert.equal(v.known,900,'100 seconds without fresh measurements must be unknown');
assert(v.temperature.some(p=>p.x===1400 && p.y===null));
assert(v.target.some(p=>p.y===22));
assert.equal(v.events.length,2);
const missing=plot({start:1000,end:2000,series:{temperatureinput1:[p(1200,18)]}});
assert.equal(missing.temperature[0].y,null);
assert.equal(missing.calling,0);
assert.equal(missing.known,0);
assert(missing.target.every(p=>p.y===null));
const offline=structuredClone(d);offline.series.gatewaystatus=[p(800,'online'),p(1105,'offline')];
assert.equal(plot(offline).calling,5);
// Real UTC seconds remain a 24-hour span on either clock change day.
for(const date of ['2026-03-29T12:00:00Z','2026-10-25T12:00:00Z']){
 const end=Date.parse(date)/1000,start=end-86400;
 const result=plot({start,end,gapSeconds:90000,series:{temperatureinput1:[p(start,18)],setpointheat:[p(start,22)],hvacheaterison:[p(start,1)]}});
 assert.equal(result.calling,86400);
}
// 3.73.13: a device with no last-heard column (the floor thermostat, the
// outdoor sensor) logs only changes. A slab that sat at 14 for eight hours
// was drawn as three hours of reading and then a hole.
const floor=plot({start:0,end:40000,gapSeconds:10800,series:{temperature:[p(-100,14),p(30000,14.5)],setpointheat:[p(-100,14)]}});
assert(floor.temperature.length>0 && floor.temperature.every(q=>q.y!=null),'a steady reading is not a gap');
assert(floor.target.every(q=>q.y===14),'and its target line is kept');
assert.equal(floor.heartbeat,false);
const floorOff=plot({start:0,end:40000,gapSeconds:10800,series:{temperature:[p(-100,14)],gatewaystatus:[p(-100,'online'),p(20000,'offline')]}});
assert(floorOff.temperature.some(q=>q.x>=20000 && q.y===null),'its gateway going offline still ends the line');
assert.equal(v.heartbeat,true,'a valve that says when it last reported keeps the three-hour rule');
assert(/over three hours old/.test(box.HeatingHistory.gapsHelp(true)));
assert(/only when it changes/.test(box.HeatingHistory.gapsHelp(false)));
// The radiator's own line (21-12 review): never "now", the age of the
// temperature itself, and the tile's reason when it is not live.
const page=name=>fs.readFileSync(new URL('../Dashboards.indigoPlugin/Contents/Resources/static/pages/'+name,import.meta.url),'utf8');
const ui={Date,Number,Set,Math,JSON,String,Intl,console,setTimeout,clearTimeout,parseFloat,parseInt,isNaN,isFinite};vm.createContext(ui);
for(const f of ['dashboards-ui.js','dashboards-action.js','dashboards-controls.js','heating-history.js']) vm.runInContext(page(f),ui);
const summary=ui.HeatingHistory.summary, secs=ago=>Math.floor(Date.now()/1000)-ago;
const local=ago=>new Date(Date.now()-ago*1000).toISOString();
const zone=(states,o)=>Object.assign({id:1,name:'Hall Radiator',enabled:true,errorState:'',setpointHeat:12,
  states:Object.assign({temperatureInput1:16.4,temperatureSeenEpoch:secs(200),lastSeen:local(60)},states)},o);
assert.equal(summary(zone({})),'16.4°C, measured 3m ago · target 12.0°C');
assert.equal(summary(zone({temperatureSeenEpoch:secs(36100)})),'Old reading: 16.4°C, measured 10h ago · target 12.0°C',
  'a ten hour old temperature is not now, however fresh the last report');
assert.equal(summary(zone({gatewayStatus:'offline'})),'Heating gateway offline. Last reading 16.4°C, measured 3m ago · target 12.0°C');
assert(summary(zone({},{enabled:false})).startsWith('Disabled in Indigo. Last reading 16.4°C'));
assert(summary(zone({},{errorState:'timeout'})).startsWith('The device reports an error. Last reading 16.4°C'));
assert(summary(zone({online:false})).startsWith('Heating gateway offline.'));
assert.equal(summary(zone({temperatureInput1:0,temperatureSeenEpoch:0},{enabled:false,setpointHeat:0})),
  'Disabled in Indigo. Temperature unavailable','never measured is not 0 degrees');
assert.equal(summary(zone({temperatureInput1:17.45},{setpointHeat:null})),'17.5°C, measured 3m ago');
assert.equal(summary({id:2,name:'Floor',enabled:true,errorState:'',states:{temperature:14}}),'14.0°C','no time given: no age, not called old');

console.log('Heating history: sparse transitions, missing values, outages and both clock changes passed.');
