import {fields,sections,type Paper,type Block} from '../model';
import {BlockView} from '../block-view';
import {conclusionFields,conclusionProgress,conclusionValue} from '../review-conclusions';
import type {Day} from '../recap-source';
import './review-conclusions.css';

export default function ReviewConclusions({paper,day,date,change,attempted}:{paper:Paper;day?:Day;date:string;change:(k:string,v:string|string[])=>void;attempted:boolean}){
 const progress=conclusionProgress(paper);
 const legacy=sections.map(s=>({...s,entries:[...fields].filter(([id])=>conclusionValue(paper,id)||Array.isArray(paper.answers[id])&&paper.answers[id].length).filter(([id])=>s.blocks.some(b=>b.id&&(id===b.id||id.startsWith(b.id+'_'))))})).filter(s=>s.entries.length);
 return <section id="exam" className="desk-exam review-conclusions">
  <div className="section-heading"><div><span className="section-kicker">第二步 / 留下自己的结论</span><h2>四项结论，不再重复复盘</h2><p>数据、题材分析与详细预案沿用上方内容。这里只记天时、地利、人和、交易各一条结论；不要求重抄，也不替你作答。</p></div><span className="conclusion-count" aria-live="polite">{progress.filled} / 4 已写</span></div>
  <div className="conclusion-links"><a href="#recap">回看当日复盘</a><a href="#leader-plan">查看龙头预案</a><a href="#oral-review">语音 / 整段文字整理</a></div>
  <div className="conclusion-cards">{conclusionFields.map((f,i)=>{
   const invalid=attempted&&progress.missing.some(m=>m.id===f.id),source=day?.sections?.find(s=>f.source.test(s.title));
   return <article className="conclusion-card" key={f.id}><header><span>{String(i+1).padStart(2,'0')}</span><h3><label htmlFor={f.id}>{f.title}</label></h3><small>{conclusionValue(paper,f.id)?'已记录':'待记录'}</small></header><p id={f.id+'-hint'}>{f.hint}</p><textarea id={f.id} aria-label={f.label} aria-required="true" aria-invalid={invalid||undefined} aria-describedby={f.id+'-hint'+(invalid?' '+f.id+'-error':'')} rows={4} maxLength={12000} value={typeof paper.answers[f.id]==='string'?paper.answers[f.id]:''} onChange={e=>change(f.id,e.target.value)} placeholder="一句结论 + 一个关键依据即可；也可说明暂不参与及原因。"/>{invalid&&<p className="conclusion-error" id={f.id+'-error'}>请写下这项结论；可以先留空保存草稿。</p>}{source&&<details className="conclusion-source"><summary>同日参考 · {source.title}</summary><p>{source.text}</p>{day?.url&&<a href={day.url} target="_blank" rel="noreferrer">打开 {date} 完整复盘</a>}</details>}</article>;
  })}</div>
  <p className="conclusion-note">四项填写后即可归档。具体买卖点、候选比较和逐股预期不在这里重复考核；私人结论仍只保存于本机。</p>
  {legacy.length>0&&<details className="conclusion-legacy"><summary>旧版已填答案 · 保留查看与修改，不计入四项进度</summary><p>没有删除或自动合并旧答案。需要时展开核对；完整备份和导出仍包含这些记录。</p>{legacy.map(s=><details key={s.title}><summary>{s.title} · {s.entries.length} 项</summary><div>{s.entries.map(([id,f])=><BlockView key={id} b={{id,type:f.options?'choice':'text',label:f.label,options:f.options,multi:f.multi,long:!f.options} as Block} answers={paper.answers} change={change}/>)}</div></details>)}</details>}
 </section>;
}
