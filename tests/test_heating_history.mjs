// Filename: test_heating_history.mjs
// Description: Real heating plot transformations: sparse changes, unknowns and clocks.
// Author: CliveS & Codex GPT-6, Claude Opus 5.6
// Date: 23-12-2026
// Version: 1.1 (the sentence of the same numbers; a radiator's own line is heating-view.js's)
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
// The same numbers in one sentence (F-206), as the page says it: what was drawn
// and nothing that was not.
const page=name=>fs.readFileSync(new URL('../Dashboards.indigoPlugin/Contents/Resources/static/pages/'+name,import.meta.url),'utf8');
// The house's clock is given, so that the times come out alike whatever clock the machine has.
const ui={INDIGO_CONFIG:{serverTz:'Europe/London'},Date,Number,Set,Map,Math,JSON,String,Intl,console,setTimeout,clearTimeout,parseFloat,parseInt,isNaN,isFinite};vm.createContext(ui);
for(const f of ['dashboards-ui.js','dashboards-action.js','dashboards-controls.js','home-view.js','heating-view.js','heating-history.js']) vm.runInContext(page(f),ui);
const H=ui.HeatingHistory, end=Date.UTC(2026,11,22,12)/1000, start=end-86400;
const day=(series,o)=>H.plot({start,end,gapSeconds:90000,...o,series:{temperatureinput1:[p(start-60,16),p(start+43200,21.5)],setpointheat:[p(start-60,19),p(end-3600,16)],hvacheaterison:[p(start-60,0),p(start+3600,1),p(start+3600+22860,0)],...series}});
const words=(view,range=24,where='at the radiator',valve=true)=>H.says(view,range,where,valve);
assert.equal(words(day()),'It was between 16.0° and 21.5° at the radiator in the last 24 hours. It was heating for 6 hours 21 minutes of that time. Its valve has been set to 16° since 11am.');
assert.equal(words(day({temperatureinput1:[p(start-60,18)],hvacheaterison:[p(start-60,0)],setpointheat:[p(start-60,17)]})),
  'It stayed at 18.0° at the radiator in the last 24 hours. It did not heat in that time. Its valve has been set to 17° all that time.');
assert.equal(words(day({setpointheat:[],hvacheaterison:[]}),24,'at the floor',false),
  'It was between 16.0° and 21.5° at the floor in the last 24 hours. Whether it was heating is not known.','what is not recorded is not said');
assert.equal(words(day({temperatureinput1:[],hvacheaterison:[],setpointheat:[]}),168),'There are no usable readings from the last seven days. Whether it was heating is not known.');
assert.match(words(day({temperatureseenepoch:[p(start-60,start-60),p(start+36000,start+36000)]},{gapSeconds:10800})),/ of the \d+\.\d hours it was heard from\./,'heating is counted only of the hours it was heard from');
assert.match(words(day(),6),/in the last six hours\./);

// The radiator's own line (21-12 review): never "now", the age of the
// temperature itself, and the tile's reason when it is not live. In the new
// look (3.110.0) the title says how it stands, the line under it what is
// known, and "Readings" when it was measured.
const V=ui.HeatingView, NOW=Date.UTC(2026,11,22,12), secs=ago=>Math.floor(NOW/1000)-ago, local=ago=>new Date(NOW-ago*1000).toISOString();
const zone=(states,o)=>Object.assign({id:1,name:'Hall Radiator',enabled:true,errorState:'',setpointHeat:12,
  states:Object.assign({temperatureInput1:16.4,temperatureSeenEpoch:secs(200),lastSeen:local(60),hvacHeaterIsOn:false,heatDemand:0},states)},o);
const own=d=>{const z=V.zones([d],null,[])[0]||{d,id:d.id,name:V.clean(d.name)}, a=V.oneAnswer(z,NOW), at=V.about(d,NOW).find(r=>r[0]==='Temperature measured');
  return [a.title,a.line.map(x=>x.t).join(''),at?at[1]:''].map(x=>x.trim()).filter(Boolean).join(' / ');};
assert.equal(own(zone({})),'The Hall radiator is not heating: it is warm enough. / It is 16.4° at the radiator, and it is set to 12°. / 3 minutes ago, at 11:56am');
assert.equal(own(zone({temperatureSeenEpoch:secs(36100)})),'The Hall radiator has sent no temperature since 1:58am. / It last read 16.4°. / 10 hours ago, at 1:58am',
  'a ten hour old temperature is not now, however fresh the last report');
assert.equal(own(zone({gatewayStatus:'offline'})),'The Hall radiator is not answering. / It last read 16.4° at 11:56am. / 3 minutes ago, at 11:56am');
assert(own(zone({},{enabled:false})).startsWith('The Hall radiator is disabled in Indigo. / It last read 16.4° at 11:56am.'));
assert(own(zone({},{errorState:'timeout'})).startsWith('The Hall radiator is not answering. / It last read 16.4° at 11:56am.'));
assert(own(zone({online:false})).startsWith('The Hall radiator is not answering.'));
assert.equal(own(zone({temperatureInput1:0,temperatureSeenEpoch:0},{enabled:false,setpointHeat:0})),
  'The Hall radiator is disabled in Indigo. / Never','never measured is not 0 degrees');
assert.equal(own(zone({temperatureInput1:17.45},{setpointHeat:null})),'The Hall radiator is not heating. / It is 17.5° at the radiator. / 3 minutes ago, at 11:56am');
assert.equal(own({id:2,name:'Floor',enabled:true,errorState:'',setpointHeat:null,states:{temperature:14,setpointHeat:null}}),'The Floor reads 14.0°.','no time given: no age, not called old');

console.log('Heating history: sparse transitions, missing values, outages, both clock changes and the sentence of the same numbers passed.');
