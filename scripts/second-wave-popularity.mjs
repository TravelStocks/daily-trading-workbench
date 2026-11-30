// Use only a dated, after-close snapshot; absence is evidence only in a complete top 100.
export function wavePopularity(section,date){
 const meta=section?.popularitySnapshot;
 const observed=Date.parse(meta?.observedAt);
 const china=Number.isFinite(observed)?new Date(observed+8*3600000).toISOString():'';
 const valid=meta?.date===date&&meta?.provider==='同花顺'&&meta?.rankingType==='day'
  &&china.slice(0,10)===date&&china.slice(11,19)>='15:00:00'&&section.status!=='missing'
  &&section.sources?.some(url=>{try{return new URL(url).hostname==='dq.10jqka.com.cn'}catch{return false}});
 const ranks=new Map(),codes=new Map();
 let malformed=false;
 for(const row of section?.rows||[]){
  const rank=Number(row[0]),code=String(row[1]).match(/(?:^|\s)(\d{6})$/)?.[1];
  if(!code||!Number.isInteger(rank)||rank<1||ranks.has(rank)||codes.has(code)){malformed=true;continue}
  ranks.set(rank,code);codes.set(code,rank);
 }
 const usable=valid&&!malformed;
 const complete=usable&&Array.from({length:100},(_,i)=>i+1).every(rank=>ranks.has(rank));
 return code=>{
  const rank=usable?codes.get(code)??null:null;
  const status=rank!==null?(rank<=100?'in':'out'):complete?'out':'pending';
  return {status,rank,date,provider:'同花顺',observedAt:valid?meta.observedAt:null,completeTop100:complete,
   sources:section?.sources||[],
   text:status==='in'?`同花顺 #${rank} · 前100达标`:status==='out'?(rank?`同花顺 #${rank} · 未达前100`:'同花顺前100未入榜（完整榜核验）'):'人气待核：缺少同日盘后有效榜单或完整前100',
   conclusion:status==='in'?'人气达标；仍须核验地位、主动性、题材与买点':status==='out'?'降级观察；不列当日合格二波候选':'待核观察；不按人气达标放行'};
 };
}
