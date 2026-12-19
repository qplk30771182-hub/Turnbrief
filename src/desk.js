const deskLabels={
  live:['Check folders every minute','每分钟刷新目录'],
  libraryMode:['Library','会话库'],addDir:['Add folder','添加目录'],addMany:['Select logs','多选日志'],
  sync:['Refresh','刷新'],libDemo:['Try demo','体验示例'],
  tabDay:['Daily log','工作日报'],tabMemo:['Memory','项目记忆'],tabGuard:['Auto-resume','额度续跑'],
  saveReport:['Save reviewed report','保存已核对的日报'],
  dailyHelp:['Local dates or file modification time. Latest excerpts can contain private text. Check before saving.','按本地日期，缺少时间时使用文件修改日期。摘录可能含隐私，请先核对。'],
  memoHelp:['Filter one project first. Notes stay in this tab until exported as plain text.','先筛选一个项目，再提取并编辑约定。笔记暂存本页，长期保留请保存明文文件。'],
  extract:['Suggest rules','提取约定'],saveMemo:['Save notes','保存笔记'],importMemo:['Load notes','导入笔记'],
  attachMemo:['Include when opening this project’s next handoff','从此项目打开交接稿时附上笔记'],
  guardHelp:['Requires Node 20+ and Codex CLI. Run the offline demo from the package. Use --new from the project with an absolute path to guard.js for real work.','需要 Node 20+ 和 Codex CLI。在发布包内运行离线演练。真实任务请在项目目录运行，使用 guard.js 的绝对路径。'],
  guardSafety:['Read-only by default. Use --write for trusted project edits. Must stay awake. Stop with Ctrl+C. May consume usage. One retry, only after confirmed availability.','默认只读。仅对可信项目添加 --write 允许编辑。保持电脑唤醒，Ctrl+C 停止。可能消耗额度。确认恢复后最多续跑一次。'],
  watchHeader:['Watch an existing Codex turn','监管已有 Codex 回合'],
  watchHelp:['First open the session, then return here. Run locally in its project. Do not run other clients on that thread.','先打开对应会话再回到这里。在其项目目录执行，请勿同时从别处续跑。'],
  configHeader:['Context alert settings','上下文提醒设置'],
  threshold:['Warn at %','提醒阈值 %'],limitLabel:['Fallback context window','缺失时的上下文容量'],
  usageHelp:['Estimated from the latest reported turn. Totals include recorded cache tokens. Missing usage stays unknown. This does not indicate quota or cost.','按最后一次用量估算，累计值含已记录的缓存用量。缺失显示横线。不能据此推断剩余额度或费用。']
}
let vault=[],folders=[],activeMemo='',currentStats=null,libPage=35,libToken=0,libTab='Day',selectedProject='',liveTimer,refreshing=false
const notes=new Map(),attach=new Set()
const fmt=n=>n==null?'—':n.toLocaleString()
function pressure(s) {
  const pct=utilization(s,Number($('manualWindow').value))
  const hot=pct!=null && pct>=Math.max(1,Math.min(100,Number($('warnAt').value)||80))
  return {hot,text:t('Context ','上下文 ')+(pct==null?'—':'≈'+pct+'%')+(hot?t(' · Save a handoff',' · 建议交接'):'')}
}
function setMeter(s) {
  currentStats=s
  const p=pressure(s)
  $('meter').className=p.hot?'hot':''
  $('meter').hidden=false
  $('meter').textContent=s.tool+' · '+fmt(s.tokens)+' tokens · '+p.text+' · '+t('Compactions ','压缩记录 ')+s.compactions
}
function downloadPlain(name,text) {
  if (!text.trim()) return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function clearLibrary() {
  libToken++
  if (liveTimer) clearInterval(liveTimer)
  liveTimer=null
  $('live').checked=false
  $('liveLabel').hidden=true
  vault=[]
  folders=[]
  selectedProject=''
  notes.clear()
  attach.clear()
  for (const k of ['query','memo','dirFiles','several','memoFile']) $(k).value=''
  for (const k of ['sessions','dailyPreview','metrics','project','engine','reportDate','libStatus','watchCmd']) {
    $(k).replaceChildren()
    $(k).textContent=''
  }
  $('attachMemo').checked=false
  $('addDir').disabled=$('addMany').disabled=$('sync').disabled=false
}
function enterLibrary() {
  mode='library'
  $('status').textContent=''
  $('native').open=false
  showMode()
}
function options(id,pairs,preferred) {
  const s=$(id)
  s.replaceChildren()
  for (const [value,label] of pairs) s.add(new Option(label,value))
  s.value=pairs.some(x=>x[0]===preferred)?preferred:(pairs[0]?.[0]??'')
}
function drawLibrary() {
  $('explain').textContent=t('Local in-memory search','仅在本机内存索引')
  $('query').placeholder=t('Search requests, answers and commands','搜索请求、回答和命令')
  const projects=new Map(vault.map(s=>[s.project,s.label||t('Unknown project','未知项目')]))
  const pp=[...projects.entries()].map(([key,name],i)=>[key,(i+1)+' · '+name])
  options('project',[['',t('All projects','所有项目')],...pp],selectedProject)
  selectedProject=$('project').value
  options('engine',[['',t('All tools','所有工具')],...Array.from(new Set(vault.map(x=>x.tool)),k=>[k,k])],$('engine').value)
  showNotes()
  renderLibrary()
}
function showNotes() {
  $('memo').value=notes.get(selectedProject)||''
  $('attachMemo').checked=attach.has(selectedProject)
  for (const id of ['attachMemo','memo','extract','saveMemo','importMemo']) $(id).disabled=!selectedProject
}
function subset() {
  return searchSessions(vault,$('query').value,$('engine').value,selectedProject)
}
function renderLibrary() {
  const hits=subset()
  const entries=hits.map(x=>x.s)
  const measured=entries.filter(x=>x.tokens!=null)
  const total=measured.reduce((n,x)=>n+x.tokens,0)
  const root=$('sessions')
  root.replaceChildren()
  const toolTotals=new Map()
  for (const s of measured) toolTotals.set(s.tool,(toolTotals.get(s.tool)||0)+s.tokens)
  $('metrics').replaceChildren(...[
    [t('Sessions','会话'),entries.length,t('Selected projects ','项目数 ')+new Set(entries.map(s=>s.project)).size],
    [t('Recorded tokens','已记录 Token'),measured.length?total:null,[...toolTotals].map(([k,n])=>k+' '+fmt(n)).join(' · ')||'—'],
    [t('Checks to review','待复查命令组'),entries.reduce((a,b)=>a+b.pending,0),t('Malformed lines ','异常行 ')+entries.reduce((a,b)=>a+b.invalid,0)],
    [t('Context alerts','上下文预警'),entries.filter(x=>pressure(x).hot).length,t('Recorded compactions ','压缩记录 ')+entries.reduce((a,b)=>a+b.compactions,0)]
  ].map(([title,count,detail])=>{
    const box=el('div','metric')
    box.append(el('span','',title),el('strong','',fmt(count)),el('small','',detail))
    return box
  }))
  if (!entries.length) root.append(el('p','empty',vault.length?t('No matches','没有匹配项'):
    t('Choose a session folder or several JSONL logs. Add another folder for cross-tool search.','选择 Codex 的 sessions 或 Claude 的 projects 目录，可继续添加另一目录跨工具检索。也可以拖入多份 JSONL。')))
  for (const {s,match} of hits.slice(0,libPage)) {
    const item=el('article','session')
    const m=el('div','meta')
    const p=pressure(s)
    m.append(el('b','',s.tool),el('span','',s.label),el('span','',localDay(s.time)||'—'),el('span','badge '+(p.hot?'failed':'ok'),p.text))
    const actions=el('div','links')
    const resume=el('button','',t('Handoff','恢复与交接'))
    const review=el('button','',t('Results','查看结果'))
    review.onclick=()=>openEntry(s,false)
    resume.onclick=()=>openEntry(s,true)
    actions.append(el('span','',fmt(s.tokens)+' tokens · '+s.pending+t(' pending',' 项待查')),review,resume)
    item.append(m,el('div','subject',s.title))
    if (match) item.append(el('p','snippet','L'+match.line+' · '+match.text))
    item.append(actions)
    root.append(item)
  }
  $('libMore').hidden=hits.length<=libPage
  const dates=[...new Set(entries.flatMap(s=>[...s.days.keys()]))].sort().reverse()
  options('reportDate',dates.map(d=>[d,d||t('Undated','无日期')]),$('reportDate').value||localDay(Date.now()))
  const r=daily(entries,$('reportDate').value,zh)
  $('dailyPreview').textContent=r.text || t('No activity for this selection','此范围暂无记录')
  $('saveReport').disabled=!r.count
  $('watchCmd').textContent=nativeResume(data).startsWith('codex ') && demo===-1?
    'node guard.js --watch '+data.sessions[0]:t('Open a Codex session with a valid ID.','请先打开含有效编号的 Codex 会话。')
  for (const tab of ['Day','Memo','Guard']) {
    $('panel'+tab).hidden=tab!==libTab
    $('tab'+tab).setAttribute('aria-pressed',String(tab===libTab))
  }
}
async function readLog(f) {
  if (!f.size || f.size>MAX_BYTES) throw Error()
  return new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
}
async function openEntry(s,handoff) {
  const token=++revision
  try {
    const source=await readLog(s.file)
    if (token!==revision) return
    reset(source)
    setMeter(s)
    if (handoff) {
      if (attach.has(s.project)) activeMemo=mask(notes.get(s.project)||'').text
      openStudio('handoff')
    }
  } catch { $('libStatus').textContent=t('Re-select the file.','文件已变动，请重新选择。') }
}
async function importLogs(files,isDemo=false) {
  if (mode!=='library' && !refreshing) enterLibrary()
  const ticket=++libToken
  let skipped=0,read=0
  const candidates=files.filter(f=>/\.(?:jsonl|ndjson)$/i.test(f.name))
    .sort((a,b)=>b.lastModified-a.lastModified)
  const next=isDemo || vault[0]?.example ? [] : vault.slice()
  let bytes=next.reduce((n,s)=>n+s.file.size,0)
  const keys=new Map(next.map((s,i)=>[s.key,i]))
  const prior=new Map(next.map(s=>[s.file.name+'@'+s.file.lastModified+'@'+s.file.size,s]))
  for (const file of candidates) {
    if (ticket!==libToken) return
    $('libStatus').textContent=t('Reading ','读取 ')+(++read)+' / '+candidates.length
    try {
      if (file.size>MAX_BYTES) throw Error()
      if (refreshing && prior.has(file.name+'@'+file.lastModified+'@'+file.size)) continue
      const fallback=file.webkitRelativePath||file.name
      const s=catalog(await readLog(file),{modified:file.lastModified,fallback})
      if (ticket!==libToken) return
      s.file=file
      s.example=isDemo
      s.key=s.id?s.tool+':'+s.id:fallback
      const idx=keys.get(s.key)
      if ((idx==null && next.length>=600) || bytes+file.size-(next[idx]?.file.size||0)>192*1024*1024) {skipped++;continue}
      if (idx!=null) {
        if (next[idx].time>s.time) continue
        bytes-=next[idx].file.size
        next[idx]=s
      } else {keys.set(s.key,next.length);next.push(s)}
      bytes+=file.size
    } catch {skipped++}
  }
  if (ticket!==libToken) return
  const old=new Set(vault.filter(x=>pressure(x).hot).map(x=>x.key))
  const alerts=next.filter(x=>pressure(x).hot && !old.has(x.key))
  vault=next
  if ($('live').checked && alerts.length) {
    $('status').textContent=alerts.length+t(' new high-context sessions. Review your library.',' 个会话触发上下文预警，请查看会话库。')
  }
  $('libStatus').textContent=(isDemo?t('Synthetic demo · ','虚构示例 · '):'')+vault.length+t(' indexed · skipped ',' 份已索引 · 跳过 ')+skipped
  libPage=35
  if (mode==='library') drawLibrary()
}
async function folderFiles(dir,depth=0) {
  const files=[]
  if (depth>12) return files
  for await (const child of dir.values()) {
    if (child.kind==='directory' && !child.name.startsWith('.') && child.name!=='node_modules') files.push(...await folderFiles(child,depth+1))
    if (child.kind==='file' && /\.(jsonl|ndjson)$/i.test(child.name)) files.push(await child.getFile())
  }
  return files
}
function connectDesk() {
  $('libraryMode').onclick=enterLibrary
  $('addMany').onclick=()=>$('several').click()
  for (const k of ['dirFiles','several']) $(k).onchange=()=>{
    const files=[...$(k).files]
    $(k).value=''
    return importLogs(files)
  }
  $('addDir').onclick=async()=>{
    if (!globalThis.showDirectoryPicker) return $('dirFiles').click()
    const ticket=libToken
    try {
      const dir=await showDirectoryPicker({mode:'read'})
      const files=await folderFiles(dir)
      if (ticket!==libToken) return
      folders.push(dir)
      $('liveLabel').hidden=false
      await importLogs(files)
    } catch(e) { if (e.name!=='AbortError' && ticket===libToken) $('dirFiles').click() }
  }
  $('sync').onclick=async()=>{
    if (!folders.length) return $('dirFiles').click()
    if (refreshing) return
    refreshing=true
    const ticket=libToken
    try {
      const files=(await Promise.all(folders.map(d=>folderFiles(d)))).flat()
      if (ticket===libToken) await importLogs(files)
    } catch { $('libStatus').textContent=t('Re-select folder','请重新选择目录') }
    finally {refreshing=false}
  }
  $('live').onchange=()=>{
    if (liveTimer) clearInterval(liveTimer)
    liveTimer=$('live').checked?setInterval(()=>{if (folders.length) $('sync').onclick()},60000):null
  }
  $('libDemo').onclick=()=>{
    if (vault.length && !vault[0].example && !confirm(t('Replace the in-memory list with examples?','用示例替换当前页面的会话列表？'))) return
    if ($('live').checked) { $('live').checked=false; $('live').onchange() }
    const files=samples.map((s,i)=>{
      const metric=i?{type:'assistant',cwd:'/work/example',message:{id:'sample',usage:{input_tokens:4100,output_tokens:560},content:[]}}:
        {type:'event_msg',payload:{type:'token_count',info:{model_context_window:100000,total_token_usage:{total_tokens:123456},last_token_usage:{total_tokens:86000}}}}
      return new File([JSON.stringify({type:'session_meta',payload:{cwd:'/work/example'}})+'\n'+s+'\n'+JSON.stringify(metric)],'sample'+i+'.jsonl')
    })
    return importLogs(files,true)
  }
  $('project').onchange=()=>{selectedProject=$('project').value;showNotes();renderLibrary()}
  $('query').oninput=$('engine').onchange=$('reportDate').onchange=()=>{libPage=35;renderLibrary()}
  $('manualWindow').onchange=$('warnAt').onchange=()=>{renderLibrary();if (currentStats){setMeter(currentStats);$('meter').hidden=true}}
  $('libMore').onclick=()=>{libPage+=35;renderLibrary()}
  $('saveReport').onclick=()=>downloadPlain('turnbrief-daily.md',$('dailyPreview').textContent)
  for (const name of ['Day','Memo','Guard']) $('tab'+name).onclick=()=>{libTab=name;renderLibrary()}
  $('memo').oninput=()=>notes.set(selectedProject,$('memo').value)
  $('extract').onclick=()=>{
    if ($('memo').value && !confirm(t('Replace notes with suggested rules?','用候选约定替换当前笔记？'))) return
    $('memo').value=projectNotes(subset().map(x=>x.s),zh).slice(0,3100)
    $('memo').oninput()
  }
  $('attachMemo').onchange=()=>{if ($('attachMemo').checked) attach.add(selectedProject);else attach.delete(selectedProject)}
  $('saveMemo').onclick=()=>downloadPlain('turnbrief-memory.txt',mask($('memo').value).text)
  $('importMemo').onclick=()=>$('memoFile').click()
  $('memoFile').onchange=async()=>{
    const f=$('memoFile').files[0],key=selectedProject,ticket=libToken
    $('memoFile').value=''
    try {
      if (!f || f.size>16000) throw Error()
      const raw=await readLog(f)
      if (raw.length>3100) throw Error()
      if (key!==selectedProject || ticket!==libToken) return
      $('memo').value=mask(raw).text
      $('memo').oninput()
    } catch { $('libStatus').textContent=t('Use UTF-8 notes up to 3100 characters.','请选择 3100 字符以内的 UTF-8 笔记。') }
  }
}
