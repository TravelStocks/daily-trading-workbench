import{a as e,i as t,n,r,t as i}from"./index-CT_RgNHp.js";var a=(e,t)=>{let n=e.answers[t];return Array.isArray(n)?n.join(`、`):n||``};function o(i,o,s){let c=s.days.find(e=>e.date===i),l=t(o),u=r.map(t=>({title:t.title,summary:e(o,t.id),facts:[],missing:!1})),d=[];o.review?.body&&d.push([`已保存的个人复盘`,o.review.body]),o.review?.next&&d.push([`已保存的补充预案`,o.review.next]);let f=new Set(r.map(e=>e.id)),p=[...d,...Object.keys(o.answers).filter(e=>!f.has(e)&&a(o,e)).map(e=>[(n.get(e)?.label||e)+` [`+e+`]`,a(o,e)])];return{date:i,title:i+` 个人复盘结论`,sections:u,sourceUrl:c?.url,sourceTitle:c?.title,pending:o.submitted?[]:l.missing.map(e=>e.label+`未记录`),answered:l.filled,submitted:o.submitted,appendix:p}}function s(e){return`# `+e.title+`

`+(e.pending.length?`待补充报告`:`已汇总报告`)+` · 来源：个人考卷与同日复盘资料

`+(e.sourceUrl?`原文：`+e.sourceUrl+`

`:``)+e.sections.map(e=>`## `+e.title+`

`+(e.summary?e.summary+`

`:``)+e.facts.map(([e,t])=>`- ${e}：${t}`).join(`
`)+(e.table?`

| `+e.table.headers.join(` | `)+` |
| `+e.table.headers.map(()=>`---`).join(` | `)+` |
`+e.table.rows.map(e=>`| `+e.map(e=>e.replaceAll(`|`,`／`).replaceAll(`
`,` `)).join(` | `)+` |`).join(`
`):``)+(e.source?`

### 同日复盘资料 · `+e.source.title+`

`+e.source.text:``)+(e.missing?`

待补充：考卷与当天复盘均未提供该模块资料。`:``)).join(`

`)+(e.pending.length?`

## 待补充与核对

`+e.pending.map(e=>`- `+e).join(`
`):``)+`

## 完整答卷底稿（全部已填字段）

`+e.appendix.map(([e,t])=>`- `+e+`：`+t).join(`
`)}var c=i();function l(e,t,n){let r=URL.createObjectURL(new Blob([t],{type:n+`;charset=utf-8`})),i=document.createElement(`a`);i.href=r,i.download=e,i.click(),setTimeout(()=>URL.revokeObjectURL(r),1e3)}var u=e=>e.replaceAll(`&`,`&amp;`).replaceAll(`<`,`&lt;`).replaceAll(`>`,`&gt;`).replaceAll(`"`,`&quot;`);function d({date:e,paper:t,archive:n,onEdit:r}){let i=o(e,t,n);function a(){let n=i.sourceUrl?`<p>同日完整复盘：<a href="`+u(i.sourceUrl)+`">`+u(i.sourceTitle||e)+`</a></p>`:`<p>同日完整复盘尚未发布，不引用其他日期。</p>`,r=i.sections.map(e=>`<section><h2>`+u(e.title)+`</h2><p>`+u(e.summary||`未记录`)+`</p></section>`).join(``),a=i.appendix.map(([e,t])=>`<dt>`+u(e)+`</dt><dd>`+u(t)+`</dd>`).join(``);l(e+`-个人复盘结论.html`,`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>`+u(i.title)+`</title><style>body{max-width:960px;margin:40px auto;padding:24px;color:#243e32;font-family:"Microsoft YaHei",sans-serif;line-height:1.9}section{border:1px solid #d7e1db;padding:24px;margin:20px 0}h2{margin-top:0}p,dd{white-space:pre-wrap;overflow-wrap:anywhere}dt{font-weight:600;margin-top:18px}dd{margin-left:0}</style></head><body><h1>`+u(i.title)+`</h1><p>`+(t.submitted?`已归档`:`草稿`)+` · `+i.answered+`/4 项结论</p>`+n+r+`<details><summary>保留的预案与旧版答案 · `+i.appendix.length+` 项</summary><dl>`+a+`</dl></details></body></html>`,`text/html`)}return(0,c.jsxs)(`article`,{className:`daily-report concise-report`,children:[(0,c.jsxs)(`div`,{className:`report-actions`,children:[(0,c.jsxs)(`div`,{children:[(0,c.jsx)(`h2`,{children:`个人复盘记录`}),(0,c.jsx)(`p`,{children:`四项结论与同日原文分开保留，不再重建一份长考卷。`})]}),(0,c.jsxs)(`div`,{children:[(0,c.jsx)(`button`,{className:`secondary-button`,onClick:r,children:`修改结论`}),(0,c.jsx)(`button`,{className:`secondary-button`,onClick:()=>l(e+`-个人复盘结论.md`,s(i),`text/markdown`),children:`导出 Markdown`}),(0,c.jsx)(`button`,{className:`secondary-button`,onClick:a,children:`导出网页记录`}),(0,c.jsx)(`button`,{className:`secondary-button`,onClick:()=>window.print(),children:`打印 / PDF`})]})]}),(0,c.jsxs)(`div`,{className:`report-cover`,children:[(0,c.jsx)(`h3`,{children:i.title}),(0,c.jsxs)(`p`,{children:[t.submitted?`已归档`:`草稿`,` · `,i.answered,` / 4 项结论`]}),i.sourceUrl?(0,c.jsx)(`a`,{href:i.sourceUrl,target:`_blank`,rel:`noreferrer`,children:`查看同日完整复盘 ↗`}):(0,c.jsx)(`p`,{children:`同日完整复盘尚未发布。这里保留独立判断，不借用其他日期。`})]}),i.sections.map(e=>(0,c.jsxs)(`section`,{className:`report-section`,children:[(0,c.jsx)(`h3`,{children:e.title}),(0,c.jsx)(`p`,{className:`report-summary`,children:e.summary||`尚未记录；旧版答案仍保留在下方底稿。`})]},e.title)),i.appendix.length>0&&(0,c.jsxs)(`details`,{className:`report-section`,children:[(0,c.jsxs)(`summary`,{children:[`保留的预案与旧版答案 · `,i.appendix.length,` 项`]}),(0,c.jsx)(`dl`,{children:i.appendix.map(([e,t])=>(0,c.jsxs)(`div`,{children:[(0,c.jsx)(`dt`,{children:e}),(0,c.jsx)(`dd`,{children:t})]},e))})]})]})}export{d as default};