import test from 'node:test';
import assert from 'node:assert/strict';
import {maxLoss,distance,attachOldLeaders,publicSnapshot} from './old-leaders.mjs';
import {parseKpl,kplSource,radarHot,radarThemes,collectLeaderInputs} from './old-leader-inputs.mjs';
import {analyzeTheme,readRhythm,themeDay,prioritize,evaluateSignal} from './old-leader-signals.mjs';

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

const rhythm=counts=>readRhythm(counts.map((count,i)=>({count,peers:count,first:count,date:day(i)})));
test('breadth is not rank: daily floor, sustained activity, repairs, repeated rotation and missing dates',()=>{
 assert.equal(rhythm([1,1,1]).pass,false);
 assert.equal(rhythm([3,0,0]).pass,true);
 assert.equal(rhythm([3,0,0]).returnToday,false);
 assert.equal(rhythm([0,0,0]).absent,3);
 assert.equal(rhythm([3,4,5]).label,'持续活跃');
 assert.equal(rhythm([7,2,2,6]).label,'一次修复');
 assert.equal(rhythm([2,3,1,4]).label,'反复轮动');
 assert.equal(rhythm([7,5,21,8,31]).turns,2);
 assert.equal(rhythm([2,null,1]).pass,null);
 assert.equal(rhythm([4,null,1]).pass,true);
 assert.equal(rhythm([2,3,null,5,6]).turns,0);
 assert.equal(rhythm([3,3,null,4,4]).full,false);
});
test('one membership per closing stock, promotion by code and no scope substitution',()=>{
 const b=fixture();
 const days=[0,1,2].map(i=>{
  const rows=[{code,name,boards:1},{code:'000002',name:'跟随',boards:i+1}];
  b.crowdingWatch.pools[day(i)].stocks=rows;
  const group=rows.map(s=>({...s,plate:'甲',tags:['乙','甲']}));
  return themeDay(b,day(i),[...group,group[1]]);
 });
 const view=analyzeTheme(days,'甲/乙',code);
 assert.deepEqual(view.points.map(p=>p.count),[2,2,2]);
 assert.equal(view.points[1].promoted,1);
 assert.equal(view.points[1].base,1);
 assert.equal(view.points[1].first,0);
 days[0].scope='other';
 days[1]=themeDay(b,day(1),[]);
 assert.deepEqual(analyzeTheme(days,'甲',code).points.map(p=>p.count),[null,null,2]);
});
function scenario(){
 const b=fixture();
 const days=[3,1,5,2,6].map((n,i)=>{
  const stocks=Array.from({length:n},(_,j)=>({code:String(600000+j),name:'样本'+j,boards:i===4&&!j?2:1,plate:'原'}));
  b.crowdingWatch.pools[day(i)].stocks=stocks;
  return themeDay(b,day(i),stocks);
 });
 const bars=Array.from({length:11},(_,i)=>({low:8+i/10,high:12,close:i===10?11:10,pct:1,volume:100+i}));
 const row={code,entry:day(0),days:4,original:'原',theme:'原',ths:18,ma5:10,ma10:9,ratio:1.2,space:{ten:20,thirty:30,near:10},fresh:['跟随']};
 const context={days,bars,ranks:days.map(()=>({ths:{[code]:18},kpl:{}})),previousClose:10,boardClose:10,alignedPeak:true,breakout:false,resealed:true,rising:true};
 return {row,context};
}
test('reseal needs a recovered close, new branches do not replace the first wave, price failure vetoes',()=>{
 const {row,context}=scenario();
 const check=(r={},c={})=>evaluateSignal({...row,...r},{...context,...c}).evidence;
 assert.equal(check().tier,0);
 assert.notEqual(check({},{boardClose:12}).tier,0);
 assert.equal(check({},{alignedPeak:false}).tier,3);
 assert.equal(check({original:'已退潮'}).tier,4);
 assert.equal(check({original:'已退潮'}).current.today,6);
 assert.equal(check({space:{near:10,ten:-1,thirty:20}}).tier,4);
 assert.equal(check({space:{near:null,ten:null,thirty:20}}).tier,3);
 assert.equal(check({ths:101}).tier,3);
 assert.equal(check({bounds:{high:11.5,low:8}},{previousClose:12,resealed:false}).tier,4);
 assert.equal(check({bounds:{high:11.5,low:8}},{resealed:false}).tier,2);
 context.bars.at(-1).pct=-1;
 assert.equal(check().risk,'题材回流，个股未跟涨');
});
test('price evidence beats popularity, both pools share ranks, no forced winner',()=>{
 const {row,context}=scenario();
 const item=(code,ths,more,signal)=>({code,ths,...evaluateSignal({...row,...more,ths},{...context,...signal})});
 const hot=item('001',1,{bounds:{high:11.2,low:8},near:true},{resealed:false});
 const first=item('002',18),tied=item('003',20);
 const wait=item('004',2,{space:{near:null}});
 const rows=[hot,first,wait];
 assert.deepEqual(prioritize(rows,[tied]),['002','003']);
 assert.deepEqual(rows.map(s=>s.priority),[1,3,null]);
 assert.equal(tied.priority,1);
 assert.deepEqual(prioritize([hot,wait],[]),[]);
 assert.equal(hot.priority,null);
});
test('a later quote, ranking or theme cannot rewrite the earlier verdict',()=>{
 const b=fixture(),d=day(38);
 const before=JSON.stringify(attachOldLeaders(b)[d]);
 b.days[day(39)].sections=[];
 b.quoteCache.stocks[code][day(39)].pct=-10;
 b.oldLeaderInputs.groups[day(39)]=[{code,name,plate:'新题材',boards:1}];
 assert.equal(JSON.stringify(attachOldLeaders(b,d)[d]),before);
});
