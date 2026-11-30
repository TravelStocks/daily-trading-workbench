import test from 'node:test';
import assert from 'node:assert/strict';
import {wavePopularity} from './second-wave-popularity.mjs';
import {attachWave} from './second-wave.mjs';
const date='2026-11-30';
const code=i=>String(i).padStart(6,'0');
const snapshot=(d=date)=>({id:'popularity',status:'complete',rows:Array.from({length:100},(_,i)=>[i+1,`样本 ${code(i+1)}`]),sources:['https://dq.10jqka.com.cn/fuyao/hot_list_data/out/hot_list/v1/stock?type=day'],popularitySnapshot:{date:d,observedAt:d+'T13:56:50Z',provider:'同花顺',rankingType:'day'}});

test('rank 100 qualifies; full top100 absence fails without inventing a rank',()=>{
 const gate=wavePopularity(snapshot(),date);
 assert.equal(gate(code(100)).status,'in');
 assert.equal(gate(code(100)).rank,100);
 assert.equal(gate(code(101)).status,'out');
 assert.equal(gate(code(101)).rank,null);
});
test('partial top50 supports known positive evidence, not a negative conclusion',()=>{
 const s=snapshot();s.rows=s.rows.slice(0,50);s.status='partial';
 assert.equal(wavePopularity(s,date)(code(1)).status,'in');
 assert.equal(wavePopularity(s,date)(code(60)).status,'pending');
});
test('missing, future, stale, intraday, wrong provider, and duplicate rows cannot pass',()=>{
 for(const modify of [s=>delete s.popularitySnapshot,s=>s.popularitySnapshot.date='2026-12-01',s=>s.popularitySnapshot.observedAt='2026-12-01T08:00:00Z',s=>s.popularitySnapshot.observedAt='2026-11-30T01:25:00Z',s=>s.popularitySnapshot.provider='其他榜',s=>s.rows.push(s.rows[0]),s=>s.rows[1][1]=s.rows[0][1],s=>s.sources=[]]){
  const s=snapshot();modify(s);assert.equal(wavePopularity(s,date)(code(1)).status,'pending');
 }
 assert.equal(wavePopularity(snapshot('2026-11-27'),date)(code(1)).status,'pending');
});
test('daily popularity removes focus, not history; next day return restores eligibility, replay is stable',()=>{
 const dates=['2026-11-26','2026-11-27',date,'2026-12-01'];
 const row={code:code(1),name:'样本',height:3,entry:dates[0],window:[],bounds:null,reversalEvent:{date:dates[1],close:10,boardClose:9,recovered:true,sources:[]}};
 const base={sessions:dates,secondWave:{[dates[1]]:{pool:{[row.code]:row}}},days:Object.fromEntries(dates.slice(2).map(d=>[d,{sections:[snapshot(d)],gaps:[]}])),crowdingWatch:{pools:Object.fromEntries(dates.map(d=>[d,{complete:true,scopeKey:'HS',stocks:[]}]))},quoteCache:{stocks:{[row.code]:Object.fromEntries(dates.map(d=>[d,{close:10,high:10.1,low:9.9,volume:100,pct:0}]))}}};
 base.days[date].sections[0].rows[0][1]='替代 600000';
 const history=JSON.stringify(base.secondWave[dates[1]]);
 attachWave(base,{from:date});
 assert.equal(base.secondWave[date].pool[row.code].popularity.status,'out');
 assert.equal(base.days[date].sections.find(s=>s.id==='second-wave-watch').focus.length,0);
 assert.equal(base.secondWave[date].pool[row.code].reversalEvent.date,dates[1]);
 assert.equal(base.days[dates[3]].sections.find(s=>s.id==='second-wave-watch').focus[0].popularity.rank,1);
 assert.equal(JSON.stringify(base.secondWave[dates[1]]),history);
 const once=JSON.stringify(base);attachWave(base,{from:date});assert.equal(JSON.stringify(base),once);
});
