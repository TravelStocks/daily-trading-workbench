import test from 'node:test';
import assert from 'node:assert/strict';
import {maxLoss,distance,attachOldLeaders,publicSnapshot} from './old-leaders.mjs';
import {parseKpl,kplSource,radarHot,radarThemes,collectLeaderInputs} from './old-leader-inputs.mjs';

const code='002111',name='样本甲';
const day=i=>new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10);
const hot=(date,rank=20)=>radarHot({day:date,rankingType:'day',fetchedAt:date+'T15:20:00+08:00',provider:'同花顺',
 source:'https://dq.10jqka.com.cn/day',stocks:[{name,code,rank}]},date);
function fixture(){
 const sessions=Array.from({length:46},(_,i)=>day(i)),pools={},days={},bars={},indices={sz399107:{}};
 for(const date of sessions){
  const stocks=date===day(10)?[{code,name,boards:4}]:[];
  pools[date]={date,scopeKey:'a',complete:true,stocks};
  days[date]={date,sections:[hot(date)],gaps:[]};
  bars[date]={close:10,low:9,high:11,pct:0,volume:100};
  indices.sz399107[date]={close:100};
 }
 return {sessions,crowdingWatch:{pools,sessions},days,quoteCache:{indices,stocks:{[code]:bars}},oldLeaderInputs:{kpl:{},groups:{}}};
}

test('compound loss: strict boundary, restart, one-day crash and gaps',()=>{
 assert.deepEqual(maxLoss([-6,-6,1,-3,-3]),{days:2,pct:-11.64});
 assert.equal(maxLoss([-10,-100/90,0,0,0]).pct,-11);
 assert.equal(maxLoss([-12,0,-8,1,-7]).pct,0);
 assert.equal(maxLoss([-6,-5,1,1,1]).pct,-10.7);
 assert.equal(maxLoss([0,0,undefined,0,0]),null);
});
test('both ranks are dated and unique, no live lookahead',()=>{
 const date=day(11),rows=Array.from({length:10},(_,i)=>'<span class="rank r1">'+(i+1)+'</span><span class="nm">'+(i===9?name:'样本'+i)+' · 涨 0%</span>').join('');
 const source='开盘啦热榜<p class="upd">'+date+' 17:20:00</p>'+rows;
 assert.equal(parseKpl(source,[day(12)]),undefined);
 assert.equal(parseKpl(source.replace('17:20','14:20'),[date]),undefined);
 assert.equal(parseKpl(source.replace('样本0','样本1'),[date]),undefined);
 const b=fixture();
 b.oldLeaderInputs.kpl[date]=parseKpl(source,[date]);
 const state=attachOldLeaders(b);
 assert.equal(state[date].rows.length,1);
 assert.equal(state[date].rows[0].kpl,10);
 assert.equal(state[date].rows[0].ths,20);
 b.days[date].sections=[hot(date,21)];
 assert.equal(attachOldLeaders(b)[date].rows.length,1);
 b.oldLeaderInputs.kpl[date].date=day(10);
 assert.equal(attachOldLeaders(b)[date].rows.length,0);
 assert.equal(radarHot({day:day(12)},date),undefined);
 assert.equal(radarThemes({day:day(12),stamp:'15:00',up:[]},date),undefined);
});
test('only traded breaks and no current three-board duplication; dated reversal',()=>{
 const b=fixture(),p=b.crowdingWatch.pools;
 p[day(12)].stocks=[{name,code,boards:1}];
 p[day(14)].stocks=[{name,code,boards:3}];
 const s=attachOldLeaders(b);
 assert.equal(s[day(10)].rows.length,0);
 assert.equal(s[day(11)].rows[0].mode,'等待确认');
 assert.equal(s[day(12)].rows[0].mode,'断板反包');
 assert.equal(s[day(14)].rows.length,0);
 assert.equal(publicSnapshot(s[day(11)]).archive,undefined);
 p[day(11)].complete=false;
 delete b.oldLeaders;
 assert.equal(attachOldLeaders(b)[day(12)].rows.length,0);
});
test('keep 30th session; remember a months-old base and redisplay on breakout without a new ranking',()=>{
 const b=fixture();
 for(let i=40;i<=45;i++)b.days[day(i)].sections=[];
 const last=day(45);
 b.quoteCache.stocks[code][last]={close:11.1,high:11.2,low:10,pct:11,volume:200};
 const s=attachOldLeaders(b);
 assert.equal(s[day(39)].rows.length,1);
 assert.equal(s[day(40)].rows.length,0);
 assert.equal(s[day(40)].tracking,1);
 assert.equal(s[last].long[0].mode,'平台突破');
 const before=JSON.stringify(s[last]);
 assert.equal(JSON.stringify(attachOldLeaders(b,day(44))[last]),before);
});
test('no unverified inclusions on missing quote or consecutive loss; archive survives',()=>{
 const b=fixture(),q=b.quoteCache.stocks[code];
 q[day(13)].pct=q[day(14)].pct=-6;
 delete q[day(15)];
 const s=attachOldLeaders(b);
 assert.deepEqual(s[day(14)].excluded,[name]);
 assert.deepEqual(s[day(15)].pending,[name]);
 assert.equal(s[day(14)].rows.length,0);
 assert.equal(s[day(20)].rows.length,1);
});
test('rolling deviation includes matching benchmark; 30-day gap is not zero',()=>{
 const b=fixture(),q=b.quoteCache.stocks[code],indices=b.quoteCache.indices;
 q[day(45)]={close:11,pct:10,volume:100};
 indices.sz399107[day(45)].close=102;
 const calc=()=>distance(code,b.sessions,q,indices);
 assert.deepEqual(calc(),{ten:92,thirty:192,index:'深证A股',near:10});
 delete indices.sz399107[day(16)];
 assert.equal(calc().thirty,null);
 assert.equal(calc().near,null);
 q[day(44)].close=7;
 assert.equal(calc().ten,null);
});
test('an incomplete source retry cannot remove a prior verified KPL snapshot',async()=>{
 const b=fixture(),d=day(45);
 b.oldLeaderInputs.kpl[d]={date:d,time:'17:00:00',source:kplSource,rows:[{name,rank:1}]};
 await collectLeaderInputs(b,[d],async()=>{throw Error('offline')});
 assert.equal(b.oldLeaderInputs.kpl[d].rows[0].rank,1);
});
