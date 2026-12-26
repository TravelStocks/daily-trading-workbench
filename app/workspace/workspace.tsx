import {lazy,memo,Suspense,useEffect,useMemo,useRef,useState} from 'react';
import {BookOpen,Download,RefreshCw,ArrowUpRight,ChevronLeft,ChevronRight,ChevronDown,Check,Settings2,ExternalLink} from 'lucide-react';
import {emptyPaper,validDate,chinaDate,type Paper} from '../model';
import {answer,marketMetrics,cycleWindow} from '../desk-model';
import ReviewConclusions from './review-conclusions';
import {conclusionFields,conclusionProgress} from '../review-conclusions';
import RecapDirectory from './recap-directory';
import PageNavigation from './page-navigation';
import TradingRules from './trading-rules';
import TradingHandbook from './trading-handbook';
import RecapDigest from './recap-digest';
import OralReview from './oral-review';
import LeaderPlan from './leader-plan';
import ExternalMarkets,{MarketContextProvider} from './market-context';
import {marketLeaders} from '../market-leaders';
import {loadArchive} from '../archive-client';
import {readRecords,saveRecord,importRecords,storageKey,type Saved} from '../local-records';
import {applyObjectiveFill} from '../autofill';
import {publicRoot,type Archive} from '../recap-source';
import SectorExplorer from './sector-explorer';
import MarketRisk from './market-risk';
import DailyBaseline from './daily-baseline';
import {useBaseline,readBaseline} from '../daily-baseline';
const DailyReport=lazy(()=>import('./daily-report'));
const ThemeExplorer=memo(SectorExplorer);
import './workspace.css';
import './onepage.css';
import './review-layout.css';
import './homepage-polish.css';
import './review-workflow.css';
import './recap-source.css';
import './tesla-theme.css';
import './journal.css';
const tone=(s:string)=>/分歧|退潮|冰点/.test(s)?'cold':/回流|修复|反弹/.test(s)?'return':/高潮|主升|发酵/.test(s)?'warm':'neutral';
function download(name:string,value:unknown){const u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
export default function Workspace(){
 const baseline=useBaseline();
 const [requiredAttemptDate,setRequiredAttemptDate]=useState('');
 const [archive,setArchive]=useState<Archive|null>(null),[records,setRecords]=useState<Saved[]>([]),[date,setDate]=useState(chinaDate()),[paper,setPaper]=useState<Paper>(emptyPaper),[ready,setReady]=useState(false),[status,setStatus]=useState('正在读取资料'),[error,setError]=useState(''),[syncing,setSyncing]=useState(false),[range,setRange]=useState('20'),[sourceOpen,setSourceOpen]=useState(false),[chapter,setChapter]=useState<number|null>(0),[showReport,setShowReport]=useState(false),[importNote,setImportNote]=useState('');
 const state=useRef({date:chinaDate(),paper:emptyPaper(),revision:0,dirty:false}),readyRef=useRef(false),archiveRef=useRef<Archive|null>(null),busy=useRef(false),blocked=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null),file=useRef<HTMLInputElement>(null),track=useRef<HTMLDivElement>(null);
 function flush(){const s=state.current;if(!s.dirty)return true;try{if(blocked.current)throw new Error('保存已暂停。请导出当前草稿，再刷新读取最新记录。');const saved=saveRecord(s.date,s.paper,s.revision);state.current={...s,revision:saved.revision,dirty:false};setRecords(readRecords());setStatus(s.paper.submitted?'已归档 · 保存在本机':'已自动保存到本机');setError('');return true}catch(e){blocked.current=true;setError((e as Error).message);setStatus('保存失败 · 请导出草稿');return false}}
 function select(d:string,a:Archive){if(!validDate(d)||!flush())return;try{const all=readRecords();setRecords(all);const saved=all.find(r=>r.date===d);const filled=applyObjectiveFill(saved?.paper||emptyPaper(),d,a);state.current={date:d,paper:filled.paper,revision:saved?.revision||0,dirty:filled.changed.length>0};setDate(d);setPaper(filled.paper);setStatus(filled.status==='archived'?'已归档 · 保留交卷时的答案':filled.status==='waiting'?'尚无可预填的同日资料':'同日客观项已核对');flush();const url=new URL(location.href);url.searchParams.set('date',d);history.replaceState(null,'',url)}catch(e){setError((e as Error).message)}}
 async function sync(initial=false,force=false){if(busy.current)return;busy.current=true;setSyncing(true);try{const [a,facts]=await Promise.all([loadArchive(force),readBaseline().catch(()=>null)]);archiveRef.current=a;setArchive(a);if(initial){readRecords();const q=new URLSearchParams(location.search).get('date');const d=q&&validDate(q)?q:[a.latest,...Object.keys(facts?.days||{})].sort().at(-1)||chinaDate();select(d,a);readyRef.current=true;setReady(true);if(location.hash)setTimeout(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView(),150)}else if(readyRef.current&&!blocked.current)select(state.current.date,a)}catch(e){setError((e as Error).message)}finally{setSyncing(false);busy.current=false}}
 useEffect(()=>{void sync(true);const id=setInterval(()=>void sync(),120000);const focus=()=>void sync();const leave=(e:BeforeUnloadEvent)=>{if(!flush()){e.preventDefault();e.returnValue=''}};const external=(e:StorageEvent)=>{if(e.key!==storageKey||!readyRef.current)return;if(state.current.dirty){blocked.current=true;setError('另一标签页已更新记录。请先导出当前草稿，再刷新读取最新记录。')}else if(archiveRef.current)select(state.current.date,archiveRef.current)};window.addEventListener('focus',focus);window.addEventListener('beforeunload',leave);window.addEventListener('storage',external);return()=>{clearInterval(id);if(timer.current)clearTimeout(timer.current);window.removeEventListener('focus',focus);window.removeEventListener('beforeunload',leave);window.removeEventListener('storage',external)}},[]);
 function edit(next:Paper){state.current={...state.current,paper:{...next,submitted:false},dirty:true};setPaper(state.current.paper);setStatus('正在保存…');if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(flush,500)}
 function change(k:string,v:string|string[]){edit({...state.current.paper,answers:{...state.current.paper.answers,...(k==='lpLeader'&&v!=='不是'?{lpOpportunity:''}:{}),[k]:v}})}
 function backup(){if(!flush()){download(state.current.date+'-未保存草稿.json',{records:[{...state.current}]});return}try{download('交易日课-完整备份-'+chinaDate()+'.json',{version:1,exportedAt:new Date().toISOString(),records:readRecords()})}catch{download('交易日课-原始记录.json',localStorage.getItem(storageKey))}}
 async function importFile(f:File){if(!flush())return;try{const result=importRecords(JSON.parse(await f.text()));setImportNote(`已导入 ${result.added} 天；保留本机已有答卷 ${result.skipped} 天。`);if(archiveRef.current)select(state.current.date,archiveRef.current)}catch(e){setError((e as Error).message)}}
 const directory=useMemo(()=>{if(!archive)return null;const entries=new Map(archive.days.map(d=>[d.date,{...d,label:'完整复盘 · '+(d.label||d.date)}]));for(const d of Object.keys(baseline?.days||{}))if(!entries.has(d))entries.set(d,{date:d,label:'仅客观数据',summary:''});return {...archive,days:[...entries.values()],latest:[...entries.keys()].sort().at(-1)||archive.latest}},[archive,baseline]);
 const reviewLink=(url?:string)=>url?.replace('https://travelstocks.github.io/daily-trading-review/',publicRoot);
 const day=archive?.days.find(d=>d.date===date);
 const nodes=new Map((archive?.days||[]).map(d=>[d.date,{date:d.date,label:d.label,original:d.label,personal:false}]));
 for(const r of [...records.filter(r=>r.date!==date),{date,paper}]){const label=r.paper.answers.f143||r.paper.answers.f5;if(typeof label==='string'&&label)nodes.set(r.date,{date:r.date,label,original:nodes.get(r.date)?.original||'',personal:true})}
 const days=[...nodes.values()].sort((a,b)=>a.date.localeCompare(b.date));
 const shown=cycleWindow(days,date,range);
 const dateList=[...new Set(days.map(d=>d.date).concat(Object.keys(baseline?.days||{}),date))].sort(),dateIndex=dateList.indexOf(date);
 const objective=baseline?.days[date];
 const fact=(name:string)=>objective?.sections.find(s=>s.id==='market')?.rows.find(r=>r[0]===name)?.[1];
 const pair=(left:string,right:string,original:string)=>fact(left)!=null&&fact(right)!=null?fact(left)+' / '+fact(right):original;
 const metric=(key:string)=>objective?.metrics[key]?.replace(/([+-]?\d+\.\d{3,})%/g,(_,v)=>Number(v).toFixed(2)+'%')||'待核';
 const metrics=objective?[
  ['沪指',metric('沪指')],['深指',metric('深指')],['创业',metric('创业板')],['科创',metric('科创50')],
  ['沪深成交额',metric('成交额')],['涨跌停家数',pair('涨停家数','跌停家数',metric('涨跌停'))],['上涨 / 下跌',pair('上涨家数','下跌家数',metric('涨跌家数'))],
  ...['一板','二板','三板','高度板','封板率','断板'].map(k=>[k,objective.metrics[k]||'待核']),
 ]:marketMetrics(day),dailyIds=conclusionFields.map(f=>f.id),completed=conclusionProgress(paper).filled;
 const heights=useMemo(()=>new Map((archive?.days||[]).map(d=>[d.date,marketLeaders(d)])),[archive]);
 const leaders=objective?.highest||heights.get(date);
 const myCycle=answer(paper,'summaryTiming')||answer(paper,'f143')||answer(paper,'f5');
 function goReport(){setShowReport(true);document.getElementById('report')?.scrollIntoView({behavior:'smooth'})}
 const requiredMissing=conclusionProgress(paper).missing,requiredAttempted=requiredAttemptDate===date;
 function submit(){
  if(state.current.paper.submitted){goReport();return;}
  const missing=conclusionProgress(state.current.paper).missing;
  setRequiredAttemptDate(state.current.date);
  if(missing.length){flush();document.getElementById(missing[0].id)?.focus();return;}
  state.current={...state.current,paper:{...state.current.paper,submitted:true},dirty:true};setPaper(state.current.paper);if(flush())goReport();
 }
 useEffect(()=>{const el=track.current?.querySelector<HTMLElement>('.selected');if(el&&track.current)track.current.scrollLeft=el.offsetLeft-track.current.offsetLeft-track.current.clientWidth/2+el.clientWidth/2},[date,range,ready]);
 return <MarketContextProvider><div className="desk-app"><a className="skip-link" href="#recap">跳转到当日复盘</a><header className="desk-header"><a className="desk-logo" href={publicRoot} title="回到每日复盘" aria-label="回到每日复盘"><span className="insignia"/><b>每日 A 股复盘</b><small>工作台</small></a><div className="desk-date"><button aria-label="上一个记录日" disabled={!ready||dateIndex<=0} onClick={()=>archive&&select(dateList[dateIndex-1],archive)}><ChevronLeft size={17}/></button><label htmlFor="review-date" className="sr-only">复盘日期</label><input id="review-date" type="date" value={date} disabled={!ready} onChange={e=>archive&&select(e.target.value,archive)}/><button aria-label="下一个记录日" disabled={!ready||dateIndex>=dateList.length-1} onClick={()=>archive&&select(dateList[dateIndex+1],archive)}><ChevronRight size={17}/></button><button className="latest-date" disabled={!ready} onClick={()=>archive&&select(directory?.latest||archive.latest,archive)}>最新</button></div><div className="desk-header-actions"><span className="save-indicator" role="status"><span/>{status}</span><details className="desk-tools"><summary aria-label="备份与数据工具"><Settings2 size={18}/><span>数据</span></summary><div><p>个人答案保存在当前浏览器。更换设备前请导出备份。</p><button onClick={backup}><Download size={16}/>导出完整备份</button><button onClick={()=>file.current?.click()}>导入 JSON 备份</button><a href={publicRoot} target="_blank" rel="noreferrer">打开复盘资料库 ↗</a></div></details></div><input ref={file} type="file" accept=".json,application/json" hidden onChange={e=>{const f=e.target.files?.[0];if(f)void importFile(f);e.target.value=''}}/></header>
 <div className="desk-layout"><RecapDirectory archive={directory} date={date} onSelect={d=>archive&&select(d,archive)}/>
 <main className="desk-main"><div className="desk-title"><div className="desk-title-copy">
 <div className="dock-label"><a href={publicRoot}>复盘首页</a><span>/</span>交易工作台<span>/</span>{date.replaceAll('-','.')}</div>
 <h1>{day?.label||'当日市场观察'}</h1><p>{day?.summary||'按交易日查看行情与预案，记录自己的判断。'}</p>
 <div className="desk-hero-actions">{day?.url?<a href={reviewLink(day.url)}>完整复盘 <ArrowUpRight size={17}/></a>:<a href="#objective-data">当日数据</a>}<a href="#exam">记录四项结论</a></div>
 </div><div className="dock-actions"><button className="sync-button" disabled={syncing} onClick={()=>void sync(false,true)}><RefreshCw size={15} className={syncing?'spinning':''}/>{syncing?'同步中':'同步最新资料'}</button>
 <a href="#leader-plan">龙头预案 <ArrowUpRight size={16}/></a>
 <a href="#report">保存与导出 <ArrowUpRight size={16}/></a></div></div>
 <PageNavigation ready={ready} completed={completed} total={dailyIds.length}/>
 {error&&<div className="error-panel" role="alert">{error}<div><button onClick={backup}>导出当前草稿 / 备份</button><button onClick={()=>void sync(!ready,true)}>重试读取</button></div></div>}{importNote&&<p role="status" className="desk-notice">{importNote}</p>}
 {!ready?<div className="desk-loading"><RefreshCw size={22} className="spinning"/><h2>正在准备当天的复盘资料</h2><p>读取市场数据、题材走势与已保存答卷。</p></div>:<>
 <section id="overview" className="market-section"><div className="market-date-row"><span>{date.replaceAll('-',' / ')}<b>盘后复盘</b></span><span className="data-status"><Check size={13}/>{day?(archive?.source==='live'?'同日复盘已同步':'已载入同日资料'):objective?'已载入独立客观数据':'等待当天客观数据'}</span></div><div className="current-cycle"><div><span className="section-kicker">所选日情绪周期 · {date}</span><h2 className={tone(day?.label||'')}>{day?.label||'待当日复盘'}</h2><p>复盘原文标注{day?.url&&<> · <a href={reviewLink(day.url!)} target="_blank" rel="noreferrer">查看来源 ↗</a></>}</p></div><div className="market-highest"><span>当日市场最高连板</span><strong>{leaders?.count!=null?<>{leaders.count}<small> 连板</small></>:'待核实'}</strong><p>{leaders?.names.length?leaders.names.join(' / '):'对应个股待同日原文核实'}</p><small>{date} · {leaders?.names.length&&leaders.names.length>1?'并列最高':'复盘口径'}</small></div><div className="my-cycle"><span>我的收盘判断</span><strong>{myCycle||'待填写'}</strong><a href="#exam">{myCycle?'修改判断':'记录结论'} ↗</a></div></div><div className="overview-label"><h3>当日市场数据</h3><span>自动同步 · 客观数据优先，来源分别保留</span></div><div className="market-metrics">{[{title:'主要指数',note:'收盘点位 / 涨跌幅',items:metrics.slice(0,4),kind:'indices'},{title:'量能与市场广度',note:'成交、涨跌与极端表现',items:metrics.slice(4,7),kind:'breadth'},{title:'连板梯队',note:'高度与晋级表现',items:metrics.slice(7),kind:'ladder'}].map(group=><div className={'metric-group '+group.kind} key={group.kind}><div className="metric-group-label"><h4>{group.title}</h4><span>{group.note}</span></div><div className="market-strip">{group.items.map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div></div>)}</div><MarketRisk date={date}/>{archive?.syncNote&&<p className="desk-notice">{archive.syncNote}</p>}
 <div className="cycle-panel"><div className="cycle-heading"><div><h2>市场情绪周期节点</h2><p>原复盘节点与你的收盘判断按日期排列；点击切换整页。</p></div><label>观察范围<select aria-label="周期观察范围" value={range} onChange={e=>setRange(e.target.value)}><option value="20">所选日前后 20 个记录日</option><option value="60">所选日前后 60 个记录日</option><option value="all">全部周期</option></select></label></div><div className="cycle-track" ref={track}>{shown.map(d=><button key={d.date} aria-pressed={d.date===date} className={'cycle-node '+tone(d.label)+(d.date===date?' selected':'')} onClick={()=>select(d.date,archive!)}><time>{d.date.slice(5)}</time><span className="node-dot"/><strong>{d.label||'未标注'}</strong><span className="node-height">{heights.get(d.date)?.count!=null?`${heights.get(d.date)!.count} 连板`: '高度待核'}</span><span className="node-leaders">{heights.get(d.date)?.names.join(' / ')||'个股待核实'}</span><small>{d.personal?'我的判断':'复盘原文'}</small></button>)}</div></div></section>
 <details id="handbook" className="journal-shelf"><summary>交易手册与常用工具 <small>交易提醒 · 盘前三问 · 情绪周期 · 计算器</small></summary><TradingRules/><TradingHandbook/></details>
 <ExternalMarkets date={date}/>
 <DailyBaseline day={objective} dates={Object.keys(baseline?.days||{}).sort().reverse()} onSelect={d=>archive&&select(d,archive)}/>
 <ThemeExplorer archive={archive!} anchor={date}/>
 <section id="recap" className="recap-content"><div className="section-heading"><div><span className="section-kicker">第一步 / {date}</span><h2>看清今日，才能安排明日</h2><p>从指数到情绪，从题材梯队到关键标的；先完成事实归档，再谈交易判断。</p></div><a href="#exam" className="text-link">写下判断 ↓</a></div><RecapDigest day={day}/>{day?<div className="recap-source-bar"><div className="recap-source-copy"><span className="recap-source-icon"><BookOpen size={19}/></span><span><b>当日复盘底稿</b><small>{date} · 保留完整内容与原始口径</small></span></div><div className="recap-source-actions"><button className="recap-source-expand" aria-expanded={sourceOpen} onClick={()=>setSourceOpen(!sourceOpen)}>{sourceOpen?'收起站内原文':'站内展开完整原文'}<ChevronDown size={15}/></button><a className="recap-source-primary" href={reviewLink(day.url)} target="_blank" rel="noreferrer">打开完整复盘<ExternalLink size={15}/></a></div></div>:<div className="desk-empty">这一天的复盘还未发布。可以先写自己的判断，同日资料发布后会自动补充。</div>}
 {sourceOpen&&<div className="source-reader">{day?.sections?.map((s,i)=><article key={s.title}><button aria-expanded={chapter===i} onClick={()=>setChapter(chapter===i?null:i)}>{s.title}<ChevronDown size={15}/></button>{chapter===i&&<p>{s.text}</p>}</article>)}</div>}
 <OralReview key={date} date={date} paper={paper} edit={edit}/>
 <LeaderPlan date={date} paper={paper} change={change}/>
 </section>
 {requiredAttempted&&requiredMissing.length>0&&<div className="required-review-notice" role="alert">四项结论还有 {requiredMissing.length} 项未记录。请补充「{requiredMissing[0].label}」后归档；草稿已自动保存，无需补写旧版考题。<a href={'#'+requiredMissing[0].id}>前往未填项</a></div>}
 <ReviewConclusions paper={paper} day={day} date={date} change={change} attempted={requiredAttempted}/>
 <section id="report" className="report-desk"><div className="section-heading"><div><span className="section-kicker">第三步 / 保存与导出</span><h2>留下结论，结束今天的复盘</h2><p>同日复盘负责完整分析，这里只汇总你的四项结论。旧答案、口述和龙头预案仍随记录保留，不生成重复的空表格。</p></div><span className={'report-state '+(paper.submitted?'submitted':'')}>{paper.submitted?'已归档':'草稿'}</span></div><div className="conclusion-export"><span>{completed} / 4 项结论已记录</span><button className="secondary-button" aria-expanded={showReport} onClick={()=>setShowReport(!showReport)}>{showReport?'收起个人记录':'查看 / 导出个人记录'}</button><button className="primary-button" onClick={submit}>{paper.submitted?'查看已归档记录':'保存四项结论并归档'}<ArrowUpRight size={16}/></button></div>{showReport&&<Suspense fallback={<div className="desk-loading">正在整理个人记录…</div>}><DailyReport date={date} paper={paper} archive={archive!} onEdit={()=>document.getElementById('exam')?.scrollIntoView({behavior:'smooth'})}/></Suspense>}</section>
 </>}
 <footer className="desk-footer"><span>交易日课 · 资料自动整理，判断留给自己。</span><span>资料截至 {directory?.latest||'—'} · 页面打开时每 2 分钟检查更新</span></footer><details className="migration-note"><summary>备份与旧站迁移说明</summary><p>个人答案只保存在当前浏览器，不上传公开仓库。旧工作台的完整 JSON 备份可从右上角“数据”导入；本机已有个人作答的同日记录会保留。</p><a href="https://daily-trading-exam-raymond.raymond-blackfire.chatgpt.site/" target="_blank" rel="noreferrer">打开旧工作台导出备份 ↗</a></details>
 </main></div></div></MarketContextProvider>
}
