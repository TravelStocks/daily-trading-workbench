import {gunzipSync} from 'node:zlib';
import {wavePopularity} from './second-wave-popularity.mjs';

const radar='https://travelstocks.github.io/A-Share-Market-Radar/resonance/';
export const kplSource='https://readhot.cn/hot/kpl-hot.html';
export const benchmark={sh000002:'上证A股',sz399107:'深证A股',sz399102:'创业板综',sh000688:'科创50'};

export function thsRanks(day){
 const section=day.sections.find(s=>s.id==='popularity');
 const lookup=wavePopularity(section,day.date), ranks={};
 for(const row of section?.rows||[]){
  const code=String(row[1]).slice(-6),{rank}=lookup(code);
  if(rank)ranks[code]=rank;
 }
 return ranks;
}
export function radarHot(raw,date){
 if(raw?.day!==date||raw.provider!=='同花顺'||raw.rankingType!=='day'||!Array.isArray(raw.stocks))return;
 const s={id:'popularity',title:'人气榜',columns:['排名','个股'],sources:[raw.source],
  rows:raw.stocks.map(x=>[x.rank,x.name+' '+x.code]),status:'partial',
  popularitySnapshot:{date,provider:raw.provider,rankingType:'day',observedAt:raw.fetchedAt},
  note:'同花顺盘后日榜 · 市场雷达留存 '+raw.fetchedAt+'，非官方定榜。'};
 const ranks=thsRanks({date,sections:[s]});
 if(!Object.keys(ranks).length)return;
 if(wavePopularity(s,date)('000000').completeTop100)s.status='complete';
 return s;
}

export function parseKpl(html,sessions){
 const stamp=html.match(/<p class="upd">(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)<\/p>/);
 if(!stamp||!sessions.includes(stamp[1])||stamp[2]<'15:00:00'||!html.includes('开盘啦热榜'))return;
 const rows=[...html.matchAll(/<span class="rank[^"]*">(\d+)<\/span>\s*<span class="nm"[^>]*>([^<]+)<\/span>/g)]
  .slice(0,10).map(m=>({rank:Number(m[1]),name:m[2].split('·')[0].trim()}));
 if(rows.length!==10||rows.some((r,i)=>r.rank!==i+1||!r.name)||new Set(rows.map(r=>r.name)).size!==10)return;
 return {date:stamp[1],time:stamp[2],source:kplSource,rows};
}

export function radarThemes(session,date){
 if(session?.day!==date||session.stamp!=='15:00'||!Array.isArray(session.up))return;
 const stocks=session.up.filter(s=>s.sealed===true&&s.poolDay===date&&s.source==='短线侠'&&s.plate&&/^\d{6}$/.test(s.code))
  .map(({code,name,boards,plate,tags})=>({code,name,boards,plate,tags:tags||[]}));
 if(stocks.length)return stocks;
}

export function indexHistory(raw,key,source){
 const rows=raw?.data?.[key]?.day;
 if(raw?.code!==0||!Array.isArray(rows))return {};
 return Object.fromEntries(rows.filter(r=>/^\d{4}-\d\d-\d\d$/.test(r[0])&&Number(r[2])>0)
  .map(([date,,price])=>[date,{date,close:Number(price),source}]));
}

// Only fill absent sessions from overlapping unadjusted bars. Never overwrite verified quotes.
export function fillHistory(saved,raw,key,source,end){
 const rows=raw?.data?.[key]?.day;
 if(raw?.code!==0||!Array.isArray(rows)||!rows.some(([d,,c])=>d<=end&&saved[d]?.close===Number(c)))return;
 if(rows.some(([d,,c])=>d<=end&&saved[d]?.close&&Math.abs(saved[d].close-Number(c))>.006))return;
 for(const [i,[date,o,c,h,l,v]] of rows.entries()){
  if(!i||date>end||saved[date]||!(Number(v)>0)||!(Number(c)>0))continue;
  const pct=100*(Number(c)/Number(rows[i-1][2])-1);
  if(Number.isFinite(pct)&&Math.abs(pct)<21)saved[date]={date,open:+o,close:+c,high:+h,low:+l,volume:+v,pct,source};
 }
}

async function download(url,kind){
 const res=await fetch(url,{signal:AbortSignal.timeout(11000)});
 if(!res.ok)throw Error('HTTP '+res.status);
 if(kind==='text')return res.text();
 if(kind==='gz'){
  const bytes=Buffer.from(await res.arrayBuffer());
  return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString());
 }
 return res.json();
}

// Reuse verified evidence on a retry. A live leaderboard can only supply its own date.
export async function collectLeaderInputs(base,dates,read=download){
 const inputs=base.oldLeaderInputs??={groups:{},kpl:{}};
 const end=dates.at(-1),sessions=base.sessions.filter(d=>d<=end);
 const safe=async(url,kind)=>{try{return await read(url,kind)}catch{return null}};
 const kpl=parseKpl(await safe(kplSource,'text')||'',dates);
 if(kpl&&(!inputs.kpl[kpl.date]||inputs.kpl[kpl.date].time<kpl.time))inputs.kpl[kpl.date]=kpl;
 await Promise.all(Object.keys(benchmark).map(async key=>{
  const saved=base.quoteCache.indices[key]||{};
  const url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+key+',day,'+sessions[0]+','+end+',90,';
  base.quoteCache.indices[key]={...saved,...indexHistory(await safe(url),key,url)};
 }));
 const evidenceDays=new Set(dates.flatMap(d=>sessions.filter(t=>t<=d).slice(-5)));
 const wanted=new Set(evidenceDays);
 const watch=new Set();
 for(const r of Object.values(base.oldLeaders?.[sessions.filter(d=>d<dates[0]).at(-1)]?.archive||{})){
  if(r.admitted)watch.add(r.code);
 }
 for(const d of sessions.slice(-31))for(const s of base.crowdingWatch.pools[d]?.stocks||[])if(s.boards>=4)watch.add(s.code);
 const batch=async(items,fn)=>{
  const list=[...items];
  for(let i=0;i<list.length;i+=4)await Promise.all(list.slice(i,i+4).map(fn));
 };
 await batch(watch,async code=>{
  const bars=base.quoteCache.stocks[code]??={};
  if(sessions.slice(-36).every(d=>bars[d]?.close))return;
  const key=(code.startsWith('6')?'sh':'sz')+code;
  const url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+key+',day,'+sessions[0]+','+end+',90,';
  fillHistory(bars,await safe(url),key,url,end);
 });
 for(const d of sessions.slice(-30))if(base.crowdingWatch.pools[d]?.stocks.some(s=>s.boards>=4))wanted.add(d);
 await batch(wanted,async d=>{
  const day=base.days[d];
  if(day&&evidenceDays.has(d)&&Object.values(thsRanks(day)).filter(rank=>rank<=20).length<20){
   const s=radarHot(await safe(radar+'hot/'+d+'.json'),d);
   if(s&&s.rows.length>Object.keys(thsRanks(day)).length){
    day.sections=[...day.sections.filter(x=>x.id!=='popularity'),s];
    day.gaps=day.gaps.filter(g=>g.id!=='popularity');
    if(s.status==='partial')day.gaps.push({id:s.id,title:s.title,status:s.status,note:s.note+' 已核 '+s.rows.length+' 个名次，非完整前百。'});
   }
  }
  if(!inputs.groups[d]&&!base.themeFactorInputs?.themes?.[d]?.length){
   const raw=await safe(radar+'history/'+d+'.json.gz','gz');
   const groups=radarThemes(raw?.session,d);
   if(groups)inputs.groups[d]=groups;
  }
 });
}
