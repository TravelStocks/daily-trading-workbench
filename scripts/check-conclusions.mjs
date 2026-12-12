import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import ts from 'typescript';

const modules=new Map();
function moduleUrl(file){
 file=path.resolve(file);
 if(modules.has(file))return modules.get(file);
 let code=file.endsWith('.json')?'export default '+fs.readFileSync(file,'utf8'):ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 code=code.replace(/from\s+(['"])(\.[^'"]+)\1/g,(_,quote,name)=>{
  let target=path.resolve(path.dirname(file),name);if(!path.extname(target))target+='.ts';
  return 'from '+JSON.stringify(moduleUrl(target));
 });
 const url='data:text/javascript;base64,'+Buffer.from(code).toString('base64');modules.set(file,url);return url;
}
const {emptyPaper,validatePaper,markdown}=await import(moduleUrl('app/model.ts'));
const {conclusionFields,conclusionProgress}=await import(moduleUrl('app/review-conclusions.ts'));
const {buildConciseReport,reportMarkdown}=await import(moduleUrl('app/report-model.ts'));
const {parseVoiceFill,applyVoiceFill}=await import(moduleUrl('app/voice-fill.ts'));
const {readRecords,saveRecord,importRecords,storageKey}=await import(moduleUrl('app/local-records.ts'));
const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
const date='2026-12-10';
const old={...emptyPaper(),answers:{f3:'原有市场判断',f170:'原候选',f38:'空仓',f42:['政策'],lpStock:'原龙头预案'},review:{cycle:'',body:'原始口述',next:'原有明日预案',sectors:[]}};
const original=JSON.stringify(old);
assert(validatePaper(old));assert.equal(conclusionProgress(old).filled,0);
const p={...old,answers:{...old.answers,...Object.fromEntries(conclusionFields.map(f=>[f.id,f.title+'：明确判断，保留边界。']))}};
assert(validatePaper(p));assert(conclusionProgress(p).complete);assert.equal(conclusionProgress(p).total,4);
assert(markdown(date,p).includes('天时：明确判断'));
assert.equal(conclusionProgress({...p,answers:{...p.answers,summaryTiming:'  '}}).filled,3);
assert.equal(conclusionProgress({...p,answers:{...p.answers,summaryTheme:'待补充'}}).filled,3);
assert.equal(conclusionProgress({...p,answers:{...p.answers,summaryExecution:'空仓等待确认'}}).filled,4);
assert.equal(JSON.stringify(old),original);
saveRecord(date,p,0);assert.deepEqual(readRecords()[0].paper,p);
const backup=JSON.parse(JSON.stringify(readRecords()));store.clear();assert.equal(importRecords({records:backup}).added,1);assert.deepEqual(readRecords()[0].paper,p);
const archived={...old,submitted:true};saveRecord('2026-12-09',archived,0);assert.deepEqual(readRecords().find(r=>r.date==='2026-12-09').paper,archived);
assert.equal(importRecords({records:[{date:'2026-12-09',paper:emptyPaper()}]}).skipped,1);
const archive={days:[{date:'2026-12-09',title:'昨天',url:'https://example.com/yesterday'},{date,title:'当天',url:'https://example.com/today'}],points:[],latest:date};
const r=buildConciseReport(date,p,archive);assert.equal(r.sections.length,4);assert.deepEqual(r.pending,[]);assert.equal(r.sourceTitle,'当天');assert(r.appendix.some(([,v])=>v==='原龙头预案'));assert(r.appendix.some(([,v])=>v==='原始口述'));
assert(!r.sections.some(s=>s.table));assert(!r.appendix.some(([label])=>label.includes('summaryTiming')));
assert(reportMarkdown(r).includes('天时：明确判断'));assert(reportMarkdown(r).includes('原有市场判断'));
assert(!buildConciseReport('2026-12-08',p,archive).sourceUrl);assert.deepEqual(buildConciseReport('2026-12-09',archived,archive).pending,[]);
const voice=parseVoiceFill('天时结论：环境偏弱。地利结论：暂无主线。人和结论：等待核心。交易结论：空仓观察。',date);
assert.equal(voice.items.length,4);const applied=applyVoiceFill(old,voice.items,voice.items.map(i=>i.id));assert(conclusionProgress(applied).complete);assert.equal(applied.answers.f3,old.answers.f3);assert.equal(applied.answers.lpStock,old.answers.lpStock);
assert(store.has(storageKey));
console.log('PASS: four conclusions, no legacy gates, old answers/archives/backup retained, date isolation, report export and voice fill.');
