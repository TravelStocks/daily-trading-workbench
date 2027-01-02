import fs from 'node:fs/promises';
import {attachOldLeaders} from './old-leaders.mjs';
import {collectLeaderInputs} from './old-leader-inputs.mjs';
import {attachWave} from './second-wave.mjs';

const file='public/data/daily-baseline.json';
const base=JSON.parse(await fs.readFile(file,'utf8'));
const dates=Object.keys(base.days).sort().slice(-5);
if(!process.argv.includes('--replay')){
 await collectLeaderInputs(base,dates);
 attachWave(base,{from:dates[0],end:dates.at(-1)});
}
const snapshots=attachOldLeaders(base,dates[0]);
for(const d of dates){
 const {total,kpl,rows,long,excluded,pending,leaders}=snapshots[d];
 console.log(d,{total,kpl,leaders,rows:rows.map(s=>s.name),long:long.map(s=>s.name),excluded,pending});
}
for(const path of [file,'docs/data/daily-baseline.json'])await fs.writeFile(path,JSON.stringify(base));
await import('./build-baseline-view.mjs');
