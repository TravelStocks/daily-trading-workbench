import {useEffect,useState} from 'react';
import type {Point} from './recap-source';
export type FactorPoint={date:string;rank:number|null;strength:number|null;high:boolean|null;limitUps:number|null};
export type FactorLeader={code:string;name:string;role:string;selectedDate:string;selectedBoards:number;points:{date:string;amount:number|null;volume:number|null;turnover:number|null;pct:number|null;volumeRatio:number|null;source:string|null}[]};
export type ThemeFactor={date:string;provider:string;window:string[];rankCoverage:number;missing:string[];reference:string;items:{code:string;name:string;rank:number|null;strength:number|null;high:boolean|null;firstHigh:boolean|null;startDate:string|null;dayNumber:number|null;streak:number;signals:string[];next:string;points:FactorPoint[];leaders:FactorLeader[]}[]};
export type BaselineSection={id:string;title:string;columns:string[];rows:(string|number|null)[][];note:string;sources:string[];status:'complete'|'partial'|'missing';factor?:ThemeFactor;history?:{label:string;lines:string[]}[];recognitionCounts?:{in:number;out:number;pending:number};focus?:{code:string;name:string;date:string;entry:string;height:number;close:number;boardClose:number|null;recovered:boolean|null;popularity?:{rank:number;date:string}}[]};
export type BaselineDay={date:string;previousDate:string;fetchedAt:string;status:string;metrics:Record<string,string>;topThemes:{name:string;code:string;rank:number;strength:number}[];strengthPoints:Point[];highest:{count:number|null;names:string[]};sections:BaselineSection[];gaps:{id:string;title:string;note:string}[]};
export type Baseline={version:1;updatedAt:string;days:Record<string,BaselineDay>;sessions:string[]};
let pending:Promise<Baseline>|undefined,loaded=0;

async function loadView(url:string){
 const response=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Missing market snapshot');
 const bytes=new Uint8Array(await response.arrayBuffer());
 // Some HTTP servers decode the file via Content-Encoding before serving it to fetch.
 const stream=new Response(bytes).body!;
 const snapshot=await new Response(bytes[0]===31&&bytes[1]===139?
  stream.pipeThrough(new DecompressionStream('gzip')):stream).json() as Baseline;
 if(snapshot.version!==1||!snapshot.days||!snapshot.updatedAt)throw Error('Invalid market snapshot');
 return snapshot;
}
export function readBaseline(){
 if(!pending||Date.now()-loaded>110000){
  loaded=Date.now();
  const local=`${import.meta.env.BASE_URL}data/daily-baseline.json`;
  // Scheduled data commits can precede the next Pages deployment.
  const cacheVersion=Math.floor(Date.now()/120000);
  const urls=location.hostname==='travelstocks.github.io'?[`https://raw.githubusercontent.com/TravelStocks/daily-trading-workbench/main/public/data/daily-baseline.json?v=${cacheVersion}`,local]:[local];
  pending=(async()=>{
   if(typeof DecompressionStream!=='undefined'){
    try{return await loadView(`${import.meta.env.BASE_URL}data/daily-view.json.gz`)}
    catch{/* Older deployments still have the full feed. */}
   }
   for(const url of urls){try{
   const r=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(15000)});
   if(!r.ok)continue;
   const j=await r.json();if(j.version===1&&j.days)return j as Baseline;
  }catch{/* Try the published snapshot when the live archive is unavailable. */}}
  throw Error('收盘数据暂不可用');
  })().catch(e=>{pending=undefined;throw e});
 }
 return pending;
}
export function useBaseline(){
 const [data,setData]=useState<Baseline|null>(null);
 useEffect(()=>{let active=true;const update=()=>void readBaseline().then(d=>{if(active)setData(d)}).catch(()=>{});update();const timer=setInterval(update,120000);return()=>{active=false;clearInterval(timer)}},[]);
 return data;
}
export function baselinePoints(data:Baseline|null){
 const points=new Map<string,Point>();
 for(const day of Object.values(data?.days||{}))for(const p of day.strengthPoints)points.set(p.date+'|'+p.name,p);
 for(const day of Object.values(data?.days||{}))for(const t of day.topThemes)points.set(day.date+'|'+t.name,{date:day.date,name:t.name,strength:t.strength,state:'',raw:String(t.strength),sourceDate:day.date,url:'https://www.duanxianxia.com/web/platerotat'});
 return [...points.values()];
}
