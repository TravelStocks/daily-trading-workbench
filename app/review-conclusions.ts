import type {Paper} from './model';

export const conclusionFields=[
 {id:'summaryTiming',title:'天时',label:'天时结论',hint:'当前环境允许什么、不允许什么？用一两句话留下判断和关键依据。',source:/天时|市场风格|复盘总纲/},
 {id:'summaryTheme',title:'地利',label:'地利结论',hint:'聚焦哪个题材，还是暂无主线？只写选择和最重要的理由。',source:/地利|各主线|题材/},
 {id:'summaryLeader',title:'人和',label:'人和结论',hint:'关注谁，地位是否确认？没有合格核心也可以说明，详细推演留在上方龙头预案。',source:/个股与地位|龙头|核心关键/},
 {id:'summaryExecution',title:'交易',label:'交易结论',hint:'明日参与还是等待？简述参与、放弃与风险边界；已有详细预案不必重写。',source:/交易计划|预案|明日作战/},
] as const;

export function conclusionValue(p:Paper,id:string){return typeof p.answers[id]==='string'?p.answers[id].trim():''}
export function conclusionProgress(p:Paper){
 const missing=conclusionFields.filter(f=>!conclusionValue(p,f.id)||/^(待填写|待补充|待核|未填写|[-—_.…\s]+)$/.test(conclusionValue(p,f.id)));
 return {filled:conclusionFields.length-missing.length,total:conclusionFields.length,missing,complete:missing.length===0};
}
