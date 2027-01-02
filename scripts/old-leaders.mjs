import {benchmark,thsRanks,kplSource} from './old-leader-inputs.mjs';
import {waveThemeAssociation} from './second-wave-themes.mjs';
import {themeDay,themeMatch,evaluateSignal,prioritize} from './old-leader-signals.mjs';

const valid=q=>q?.close>0&&q.volume>0&&Number.isFinite(q.pct);
const round=n=>Math.round(n*1e6)/1e6;
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const clean=s=>s.normalize('NFKC').replace(/\s/g,'').toUpperCase();
const full=(p,date)=>p?.date===date&&p.complete&&Array.isArray(p.stocks);
const aligned=(q,p)=>valid(q)&&valid(p)&&Math.abs(q.close-p.close*(1+q.pct/100))<=Math.max(.012,q.close*.00015);

export function maxLoss(pcts){
 if(pcts.length!==5||!pcts.every(Number.isFinite))return null;
 let result={days:0,pct:0},days=0,factor=1;
 for(const n of pcts){
  if(n>=0){days=0;factor=1;continue}
  days++;factor*=1+n/100;
  if(days>=2&&factor-1<result.pct/100)result={days,pct:round(100*(factor-1))};
 }
 return result;
}

// Screen closing deviations, not tomorrow's permissible price increase.
export function distance(code,dates,quotes,indices){
 const key=/^68/.test(code)?'sh000688':/^60/.test(code)?'sh000002':/^30/.test(code)?'sz399102':/^00/.test(code)?'sz399107':null;
 const index=indices?.[key];
 function gap(n,threshold){
  const keys=dates.slice(-n-1);
  if(!index||keys.length!==n+1||keys.some((d,i)=>!(index[d]?.close>0)||!valid(quotes[d])||
    (i&&!aligned(quotes[d],quotes[keys[i-1]]))))return null;
  const end=keys.at(-1);
  const deviation=Math.max(...keys.slice(0,-1).map(d=>100*(quotes[end].close/quotes[d].close-index[end].close/index[d].close)));
  return round(threshold-deviation);
 }
 const ten=gap(10,100),thirty=gap(30,200);
 return {ten,thirty,index:benchmark[key]||null,near:ten===null||thirty===null?null:ten<=thirty?10:30};
}

function themes(base,date){
 const groups=base.themeFactorInputs?.themes?.[date];
 return groups?.length?groups.flatMap(g=>g.stocks.map(s=>({...s,plate:g.name,tags:[]}))):base.oldLeaderInputs?.groups?.[date]||[];
}

function ranks(base,d){
 const day=base.days[d],ths=day?thsRanks(day):{},kpl={},names=new Map();
 const add=(name,code)=>{
  if(!name||!/^\d{6}$/.test(code))return;
  const key=clean(name);
  if(!names.has(key))names.set(key,code);
  if(names.get(key)!==code)names.set(key,null);
 };
 for(const s of day?.sections.find(s=>s.id==='popularity')?.rows||[]){
  const code=String(s[1]).slice(-6);
  if(ths[code])add(String(s[1]).slice(0,-6),code);
 }
 for(const t of base.sessions.filter(t=>t<=d).slice(-30)){
  for(const s of base.crowdingWatch.pools[t]?.stocks||[])add(s.name,s.code);
 }
 const snapshot=base.oldLeaderInputs?.kpl?.[d];
 if(snapshot?.date===d&&snapshot.source===kplSource&&snapshot.time>='15:00:00'){
  for(const s of snapshot.rows){
   const code=names.get(clean(s.name));
   if(code&&s.rank>=1&&s.rank<=10)kpl[code]=s.rank;
  }
 }
 return {ths,kpl,thsTime:day?.sections.find(s=>s.id==='popularity')?.popularitySnapshot?.observedAt,kplTime:snapshot?.time};
}

function boardTheme(base,s,entry,peak){
 return waveThemeAssociation(base,{code:s.code,height:s.boards,entry})?.groups[0]?.name||
  themes(base,peak).find(t=>t.code===s.code)?.plate||null;
}

function candidate(base,r,dates,ranking,group,previous,days,rankHistory){
 const {code,entry,peak,original}=r,date=dates.at(-1),quotes=base.quoteCache.stocks[code]||{};
 const bars=dates.slice(-11).map(d=>quotes[d]),q=bars.at(-1),five=bars.slice(-5);
 if(five.length!==5||!five.every(valid))return {missing:true};
 const loss=maxLoss(five.map(x=>x.pct));
 if(loss.pct< -11)return {excluded:true};
 const limit=base.crowdingWatch.pools[date].stocks;
 const today=group.find(x=>x.code===code);
 const theme=today?.plate||original;
 const matches=s=>themeMatch(s,theme);
 const members=new Set(group.filter(matches).map(t=>t.code));
 const waveStart=dates.indexOf(peak)-r.height+1;
 const others=limit.filter(s=>s.code!==code&&members.has(s.code)&&s.boards>0&&dates.length-s.boards>waveStart);
 const best=s=>Math.min(ranking.ths[s.code]??Infinity,ranking.kpl[s.code]??Infinity);
 others.sort((a,b)=>b.boards-a.boards||best(a)-best(b)||a.code.localeCompare(b.code));
 const fresh=others.filter(s=>s.boards===others[0].boards&&best(s)===best(others[0]));
 const snapshot=base.secondWave?.[date];
 const active=snapshot?.pool?.[code]||snapshot?.removed?.find(s=>s.code===code&&s.entry===entry);
 const wave=active?.entry===entry?active:null;
 const history=dates.slice(Math.max(dates.indexOf(entry),dates.length-21),-1);
 // After a lost platform the long archive may establish a new, independent base.
 let bounds=wave?.bounds?.to<date?wave.bounds:null;
 if(!bounds&&history.length>=3){
  const list=history.map(d=>quotes[d]);
  if(list.every((x,i)=>valid(x)&&x.low>0&&x.high>=x.low&&(!i||aligned(x,list[i-1])))&&
    Math.max(...list.slice(-3).map(x=>x.low))<=Math.min(...list.slice(-3).map(x=>x.high)))
   bounds={high:Math.max(...list.map(x=>x.high)),low:Math.min(...list.map(x=>x.low)),from:history[0],to:history.at(-1)};
 }
 const comparable=bars.length===11&&bars.slice(1).every((x,i)=>aligned(x,bars[i]));
 const ma5=comparable?mean(five.map(x=>x.close)):null,ma10=comparable?mean(bars.slice(-10).map(x=>x.close)):null;
 const ratio=bars.length>=6&&valid(bars.at(-6))?q.volume/mean(bars.slice(-6,-1).map(x=>x.volume)):null;
 const prior=base.crowdingWatch.pools[entry];
 const regained=dates.at(-2)===entry&&full(prior,entry)&&prior.scopeKey===base.crowdingWatch.pools[date].scopeKey&&
  limit.some(s=>s.code===code&&s.boards===1);
 const breakout=bounds&&aligned(q,bars.at(-2))&&q.close>bounds.high&&bars.at(-2).close<=bounds.high;
 const near=bounds&&q.close<=bounds.high&&q.close>=bounds.high*.97;
 const rising=comparable&&ma5>=ma10&&q.close>=ma5&&ma5>mean(bars.slice(-6,-1).map(x=>x.close));
 const since=dates.length-1-dates.indexOf(entry);
 const row={...r,days:since,long:dates.length-dates.indexOf(peak)>30,theme,
  ths:ranking.ths[code],kpl:ranking.kpl[code],prevThs:previous.ths[code],prevKpl:previous.kpl[code],
  loss,space:distance(code,dates,quotes,base.quoteCache.indices),
  fresh:fresh.map(s=>s.name+' '+s.boards+'板'),ratio,ma5,ma10,bounds,
  trend:five.map(x=>[x.close,x.volume]),near,previousReversal:wave?.reversalEvent?.date};
 const alignedPeak=regained&&aligned(q,bars.at(-2))&&aligned(bars.at(-2),quotes[peak]);
 return {...row,...evaluateSignal(row,{days,bars,ranks:rankHistory,previousClose:bars.at(-2).close,
  boardClose:quotes[peak]?.close,alignedPeak,breakout,resealed:regained,rising})};
}

export function attachOldLeaders(base,from=base.sessions[0]){
 const snapshots=base.oldLeaders??={},pools=base.crowdingWatch.pools;
 const sessions=[...new Set([...(base.crowdingWatch.sessions||[]),...base.sessions])].sort();
 let archive={};
 const cache=new Map();
 function context(d){
  if(!cache.has(d)){
   const group=themes(base,d);
   cache.set(d,{group,rank:ranks(base,d),day:themeDay(base,d,group)});
  }
  return cache.get(d);
 }
 for(let i=1;i<sessions.length;i++){
  const d=sessions[i],prev=sessions[i-1],day=base.days[d];
  if(d>base.sessions.at(-1))break;
  if(d<from&&snapshots[d]){archive=structuredClone(snapshots[d].archive);continue}
  const pool=pools[d],prior=pools[prev],complete=full(pool,d),dates=sessions.slice(0,i+1);
  if(complete&&full(prior,prev)&&prior.scopeKey&&prior.scopeKey===pool.scopeKey){
   for(const s of prior.stocks){
    if(!Number.isInteger(s.boards)||s.boards<4||pool.stocks.some(x=>x.code===s.code)||!valid(base.quoteCache.stocks[s.code]?.[d]))continue;
    archive[s.code]={name:s.name,code:s.code,height:s.boards,entry:d,peak:prev,original:boardTheme(base,s,d,prev)};
   }
  }
  if(!day)continue;
  const {rank:ranking,group}=context(d),previous=context(prev).rank,rows=[],long=[],pending=[],excluded=[];
  const history=dates.slice(-5).map(context),days=history.map(h=>h.day),rankHistory=history.map(h=>h.rank);
  const total=Object.values(ranking.ths).filter(n=>n<=20).length,kpl=Object.keys(ranking.kpl).length;
  const current=new Set(pool?.stocks?.filter(s=>s.boards>=3).map(s=>s.code));
  const tracked=[];
  for(const r of Object.values(archive)){
   const saved=r.admitted&&dates.length-dates.indexOf(r.peak)>30;
   const record=saved?{name:r.name,code:r.code,height:r.height,peak:r.peak,original:r.original,
    status:!complete?'涨停池待核':current.has(r.code)?'已在三板及以上':'继续跟踪'}:null;
   if(record)tracked.push(record);
   const hit=ranking.ths[r.code]<=20||ranking.kpl[r.code]<=10;
   if(!complete||current.has(r.code)||(!r.admitted&&!hit))continue;
   const item=candidate(base,r,dates,ranking,group,previous,days,rankHistory);
   if(item.missing){if(record)record.status='行情待核';if(hit)pending.push(r.name);continue}
   if(item.excluded){if(record)record.status='连跌过滤';if(hit)excluded.push(r.name);continue}
   if(!item.long&&hit){r.admitted??=d;rows.push(item)}
   else if(record&&(hit||item.near||item.mode==='平台突破'||item.rotation)){
    record.status='今日重看';long.push(item);
   }
  }
  const leaders=prioritize(rows,long);
  const gap=dates.slice(-30).some(t=>!full(pools[t],t))||dates.length<30;
  const ladder=complete?pool.stocks.filter(s=>s.boards>=3).map(s=>{
   const q=base.quoteCache.stocks[s.code]||{};
   return {...s,theme:group.find(g=>g.code===s.code)?.plate,ratio:q[prev]?.volume>0&&q[d]?.volume>0?q[d].volume/q[prev].volume:null,amount:q[d]?.amount};
  }).sort((a,b)=>b.boards-a.boards):null;
  snapshots[d]={version:2,date:d,ladder,rows,long,leaders,archive:structuredClone(archive),
   total,kpl,thsTime:ranking.thsTime,kplTime:ranking.kplTime,pending,excluded,gap,
   tracking:tracked.length,tracked};
 }
 return snapshots;
}

export function publicSnapshot(snapshot){
 if(!snapshot)return null;
 const {archive,...view}=snapshot;
 return view;
}
