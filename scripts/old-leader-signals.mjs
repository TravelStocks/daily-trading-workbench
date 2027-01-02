// Compare the same closing universe throughout. A missing classification is not a zero.
export function themeMatch(stock,name){
 if(!name||name==='其他概念')return false;
 const parts=name.split(/[\/、]/).map(x=>x.trim()).filter(Boolean);
 return [stock.plate,...stock.tags||[]].some(n=>n===name||parts.includes(n));
}

export function themeDay(base,date,group){
 const pool=base.crowdingWatch.pools[date];
 const source=base.themeFactorInputs?.themes?.[date]?.length?'复盘分组':'雷达标签';
 const scope=source+':'+pool?.scopeKey;
 const stocks=new Map(),universe=new Map((pool?.stocks||[]).map(s=>[s.code,s]));
 for(const s of group){
  const row=universe.get(s.code);
  if(!row||!s.plate)continue;
  if(!stocks.has(s.code))stocks.set(s.code,{...row,labels:[]});
  stocks.get(s.code).labels.push(s);
 }
 const complete=pool?.date===date&&pool.complete&&pool.scopeKey&&stocks.size===universe.size&&
  [...universe.values()].every(s=>Number.isInteger(s.boards)&&s.boards>=1);
 const rank=base.themeFactorInputs?.ranks?.[date];
 const ranks=rank?.provider==='duanxianxia'&&rank.date===date?rank.rows:[];
 return {date,source,scope,complete,stocks:[...stocks.values()],ranks};
}

function themePoint(day,scope,name,code){
 const {date,stocks,ranks,complete}=day;
 const rank=ranks?.find(r=>r.name===name);
 const point={date,rank:rank?.rank??null,strength:rank?.strength??null};
 if(!complete||day.scope!==scope||!name||name==='其他概念')return {...point,count:null,first:null};
 const hit=stocks.filter(s=>s.labels.some(label=>themeMatch(label,name)));
 const peers=hit.filter(s=>s.code!==code);
 return {...point,count:hit.length,peers:peers.length,names:hit.map(s=>s.name),
  firstCodes:peers.filter(s=>s.boards===1).map(s=>s.code),secondCodes:peers.filter(s=>s.boards===2).map(s=>s.code),
  first:peers.filter(s=>s.boards===1).length,continuing:peers.filter(s=>s.boards>=2).length};
}

export function readRhythm(points){
 const recent=points.slice(-3),today=points.at(-1);
 const full=recent.length===3&&recent.every(p=>p.count!==null);
 const lastHit=recent.findLast(p=>p.count>=3)?.date;
 const lastSeen=points.findLast(p=>p.count>0)?.date;
 const pass=lastHit?true:full?false:null;
 let absent=0;
 for(const p of points.slice().reverse()){
  if(p.count!==0)break;
  absent++;
 }
 // A turn needs actual breadth recovery, including other stocks. Equal days keep the prior leg.
 let turns=0,weak=false,leg=null;
 for(const [i,p] of points.entries()){
  const prev=points[i-1];
  if(!prev||p.count===null||prev.count===null){
   weak=false;turns=0;leg=null;continue;
  }
  if(p.count<prev.count){leg='收窄';weak=true}
  else if(p.count<3)continue;
  else if(p.count>prev.count&&p.peers>prev.peers){
   if(prev.count<3)weak=true;
   leg=weak?'回流':'扩散';
   if(weak)turns++;
   weak=false;
  }else continue;
  p.leg=leg;
 }
 const active=recent.filter(p=>p.count>0).length;
 const sustained=full&&recent.every(p=>p.count>=3);
 const refills=recent.filter(p=>p.first>0).length;
 const label=!full?'节奏待核':absent>=3?'连续缺席':absent?'今日缺席':!pass?'广度不足':
  weak||today.count<3?'广度收窄':turns>=2?'反复轮动':turns===1?'一次修复':sustained?'持续活跃':'节奏待核';
 return {points,pass,full,lastSeen,lastHit,absent,active,sustained,refills,turns,label,
  returnToday:today.leg==='回流',today:today.count};
}

export function analyzeTheme(days,name,code){
 const points=days.map(day=>themePoint(day,days.at(-1).scope,name,code));
 let prior;
 for(const p of points){
  if(prior&&p.secondCodes){
   p.base=prior.length;
   p.promoted=prior.filter(id=>p.secondCodes.includes(id)).length;
  }
  prior=p.firstCodes;
  delete p.firstCodes;delete p.secondCodes;
 }
 return {name,source:days.at(-1).scope,...readRhythm(points)};
}

const num=n=>n.toFixed(2);
export function evaluateSignal(row,{days,bars,ranks,previousClose,boardClose,alignedPeak,breakout,resealed,rising}){
 const {code,ma5,ma10,bounds,ratio,space}=row;
 const five=bars.slice(-5),q=five.at(-1);
 const original=analyzeTheme(days,row.original,code);
 const current=row.theme!==row.original?analyzeTheme(days,row.theme,code):null;
 const today=original.points.at(-1);
 const history=five.map((bar,i)=>{
  const date=days[i].date,hot=ranks[i];
  const prior=bars.slice(Math.max(0,bars.length-10+i),bars.length-5+i);
  const avg=prior.length===5&&prior.every(x=>x?.volume>0)?prior.reduce((n,x)=>n+x.volume,0)/5:null;
  return {date,pct:bar.pct,low:bar.low,volumeRatio:avg?bar.volume/avg:null,
   ths:hot.ths[code],kpl:hot.kpl[code]};
 });
 const hits=history.filter(h=>h.ths>0&&h.ths<=20).length;
 const known=history.filter(h=>h.ths).length;
 const popular=hits>=3&&row.ths>0&&row.ths<=20;
 const inTop100=row.ths>0&&row.ths<=100;
 const attention=popular?'持续在前排':!row.ths?'今日待核':row.ths>20?'今日在前20外':known<5?'持续性待核':'间歇入榜';
 const upLows=five.slice(-3).every((x,i)=>x.low>0&&(!i||x.low>five[i+1].low));
 const fallingLows=five.slice(-3).every((x,i)=>x.low>0&&(!i||x.low<five[i+1].low));
 const weakDays=original.points.flatMap((p,i)=>p.leg==='收窄'&&p.date>=row.entry?[i]:[]);
 const held=weakDays.length>0&&weakDays.every(i=>five[i-1].low>0&&five[i].low>=five[i-1].low);
 const response=original.returnToday?q.pct>0?'回流跟涨':'回流未跟涨':null;
 const progression=today.promoted>0;
 const peerSupport=original.full&&original.pass&&today.count>=3&&today.peers>=2&&today.first>0&&original.refills>=2;
 const reclaimed=resealed&&alignedPeak&&q.close>=boardClose;
 const extended=bounds&&previousClose>bounds.high&&q.close>bounds.high;
 const failed=bounds&&previousClose>bounds.high&&q.close<=bounds.high;
 const lost=bounds&&q.close<bounds.low;
 const rejected=bounds&&q.high>bounds.high&&q.close<=bounds.high;
 const below=ma10!==null&&q.close<ma10;
 const over=space.ten!==null&&space.ten<=0||space.thirty!==null&&space.thirty<=0;
 const lack=ma5===null||!inTop100||space.near===null||!original.full||resealed&&!alignedPeak;
 const risk=over?'异动估算到线，核对公告':lost?'收盘跌破平台':failed?'突破后收回平台内':
  below?'收盘跌破十日线':original.absent>=3?'原题材连续三日缺席':original.returnToday&&q.pct<=0?'题材回流，个股未跟涨':
  fallingLows?'近三日低点下移':null;
 const volume=ratio>1;
 const volumeRun=history.some((h,i)=>i>0&&h.volumeRatio>1&&history[i-1].volumeRatio>1);
 const platform=breakout||extended;
 const support=rising&&upLows;
 const trigger=reclaimed||breakout;
 const crowd=original.turns>=2&&held&&popular&&support&&peerSupport&&row.days>=3&&response==='回流跟涨';
 const reversal=resealed?(reclaimed?'收复末板':'末板待收复'):null;
 const mode=resealed?'断板反包':breakout?'平台突破':lost?'平台失守':failed?'突破失守':rejected?'冲高未突破':
  extended?'突破后守稳':row.near?'临近平台上沿':crowd&&q.low<=ma5?'高位抱团趋势低吸':'等待确认';
 const type=risk?'重新评估':lack?'等待确认':trigger&&peerSupport&&row.fresh.length?'龙头二波候选':
  extended&&support&&row.days>=3?'连板转趋势候选':crowd?'抱团龙候选':rising&&row.days>=3?'连板转趋势候选':'等待确认';
 const signal=reclaimed?'断板次日封板，收复末板 '+num(boardClose):resealed?alignedPeak?'次日封板，未收复末板 '+num(boardClose):'次日封板，前板价格待核':
  breakout?'收盘突破 '+num(bounds.high):lost?'失守平台下沿 '+num(bounds.low):failed?'失守平台上沿 '+num(bounds.high):rejected?'盘中越过 '+num(bounds.high)+'，收盘回落':
  extended?'连续收在 '+num(bounds.high)+' 之上':row.near?'尚未收过 '+num(bounds.high):
  support?'五日线向上，近三日低点抬高':rising?'五日线向上，收盘守稳':below?'跌破十日线':'尚未出现有效突破';
 const proof=trigger&&volume&&support&&peerSupport&&popular&&progression&&row.fresh.length&&original.label!=='广度收窄';
 const confirmed=!rejected&&(trigger||platform&&support||crowd&&!row.near)&&peerSupport&&rising;
 const tier=risk?4:lack?3:proof?0:confirmed?1:2;
 const level=['多项共振','结构成立','等待触发','资料待核','反证优先'][tier];
 const check=risk?'先核实：'+risk:!original.full?'补核原题材近三日涨停分组':!inTop100?'核对同花顺前百资格':
  ma5===null?'核对价格口径及均线':space.near===null?'补核两档异动空间':resealed&&!reclaimed?'核对是否收复前板收盘价':
  !peerSupport?'等原题材补足首板与梯队':row.near||rejected?'等放量收过 '+num(bounds.high):!rising?'等收盘站稳上行五日线':
  row.days===0?'看次日能否封板并收复末板':original.label==='广度收窄'?'看原题材能否再扩散':
  !volume?'量为前五日均量的 '+num(ratio)+' 倍，放量待确认':!popular?'等人气连续性验证':!row.fresh.length?'核对同题材新前排':
  !progression?'看同题材首板能否晋级':'看次日承接与同题材前排晋级';
 const anchor=trigger?(reclaimed?boardClose:bounds.high):ma5;
 const invalid=anchor?(q.close<anchor?'已跌破 ':'收盘失守 ')+num(anchor)+'（'+(trigger?reclaimed?'末板':'平台上沿':'五日线')+'）':'价格基准待核';
 // Ordinal evidence only. No weighting of popularity ranks and no estimated success probability.
 const order=[tier,...(tier>=3?[]:[trigger&&volume?0:platform&&support?1:trigger?2:crowd?3:4,
  peerSupport?0:1,progression?0:1,support?0:1,original.returnToday&&response==='回流跟涨'?0:1,popular?0:1,volume?0:1])];
 return {type,mode,reason:signal,check,rotation:original.returnToday,
  evidence:{original,current,history,hits,known,attention,held,weakDays:weakDays.length,response,peerSupport,
   upLows,volume,volumeRun,reversal,invalid,risk,level,tier,order}};
}

function compare(a,b){
 const A=a.evidence.order,B=b.evidence.order;
 for(let i=0;i<A.length;i++)if(A[i]!==B[i])return A[i]-B[i];
 return 0;
}
export function prioritize(rows,long){
 const all=[...rows,...long].sort((a,b)=>compare(a,b)||a.code.localeCompare(b.code));
 for(const [i,r] of all.entries()){
  r.priority=r.evidence.tier>=3||all[0].evidence.tier>1?null:i&&compare(r,all[i-1])===0?all[i-1].priority:i+1;
 }
 rows.sort(compare);long.sort(compare);
 return all.filter(r=>r.priority===1&&r.evidence.tier<=1).map(r=>r.code);
}
