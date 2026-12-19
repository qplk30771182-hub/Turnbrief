const $ = id => document.getElementById(id)
let zh = navigator.language.startsWith('zh')
const t = (en,cn) => zh ? cn : en
let data, rows, ids, demo, pageSize, revision = 0, warning = '', privateMode = true, result
const hints = {
  fixture:['Check that test fixtures are available before retrying.','可能缺少测试数据。先确认测试夹具已准备好，再复测。'],
  module:['Check the active environment and installed dependencies.','可能缺少依赖。核对当前运行环境与项目依赖。'],
  path:['Check the working directory and whether the file exists.','可能找不到文件。核对工作目录和文件是否存在。'],
  port:['Check for another service using the same port.','端口可能已占用。检查是否重复启动了服务。'],
  permissions:['Check file ownership and required permissions.','可能没有访问权限。核对文件所有者和所需权限。'],
  timeout:['Check whether the service is available and where the wait starts.','可能超时。检查服务可用性和等待发生的位置。'],
  assert:['Compare expected and actual values in the failing test.','可能是断言失败。对照失败测试中的实际值和预期值。'],
  program:['Check whether the executable is on PATH.','可能找不到命令。检查程序是否已安装及 PATH 设置。'],
  pending:['Check the original terminal for overlapping or missing results.','执行可能重叠或结果缺失。请回到原终端核实。'],
  inspect:['Read the last failure locally before deciding whether to retry.','先在本机查看最后一次失败信息，再决定是否重试。']
}
const labels = {
  ...deskLabels,
  locate:['Find a log','日志在哪？'],
  locateHelp:['Open a folder in your file manager, sort by date and drag in one .jsonl file. Common locations are shown below. The app does not scan your computer.','将下方常用目录粘贴进文件管理器，按修改日期排序，拖入一个 .jsonl 文件。应用不会扫描电脑。'],
  ...editorLabels,
  local:['Offline only','仅在本机处理'], title:['Pick up where you left off','从上次中断的地方继续'],
  hint:['Drop a Codex or Claude Code log or a saved Turnbrief snapshot.','拖入 Codex、Claude Code 日志或保存过的交接快照。'],
  checksMode:['Results only','仅分享结果'], excerptMode:['Select excerpts','选择原文摘录'],
  wipe:['Clear all · Esc','全部清空 · Esc'],pending:['Only unresolved','只看待复查'],
  ack:['I checked the full preview for private information.','我已检查完整预览，确认这些文字可以分享。'],
  open:['Open session','打开会话'], timeline:['Timeline','会话记录'], clear:['Clear','清空'],
  smart:['Suggested','推荐'], all:['Select all','全选'], none:['None','取消'], more:['Show more','显示更多'],
  preview:['Export preview','导出预览'], options:['Masking & limits','脱敏与长度设置'],
  mask:['Also mask these exact phrases, one per line','额外隐藏的词句，每行一条，区分大小写'],
  details:['Include failed output (may expose private data)','附上失败输出（可能暴露隐私）'],
  limit:['Characters per item','每条字符上限'], copy:['Copy','复制'],
  warning:['Esc clears the page. Clipboard history and saved copies remain.','Esc 可清空页面，已经复制或下载的内容需单独处理。']
}
function el(tag,cls,text) {
  const e = document.createElement(tag)
  e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}
function translate() {
  document.documentElement.lang = t('en','zh-CN')
  document.querySelectorAll('[data-i]').forEach(e => e.textContent = t(...labels[e.dataset.i]))
  $('lang').textContent = t('中文','English')
  $('filter').placeholder = t('Search masked text','搜索脱敏后的内容')
  $('note').placeholder = t('Next step for the reviewer (optional)','给接手人的下一步建议（选填）')
  for (const id of ['filter','note']) $(id).setAttribute('aria-label',$(id).placeholder)
  const filter = $('view').value
  $('view').replaceChildren()
  for (const [key,name] of Object.entries({all:t('All items','全部记录'),command:t('Commands','命令'),
    failed:t('Failures','失败'),unknown:t('Unknown','未知'),masks:t('Masked','已脱敏'),picked:t('Selected','已选')}))
    $('view').add(new Option(name,key))
  $('view').value = filter || 'all'
  refresh()
  showMode()
}
function refresh() {
  document.body.classList[privateMode?'add':'remove']('private')
  $('checksMode').setAttribute('aria-pressed',String(privateMode))
  $('excerptMode').setAttribute('aria-pressed',String(!privateMode))
  $('timeline').textContent = privateMode ? t('Local review','本机复查') : t(...labels.timeline)
  $('explain').textContent = privateMode ? t('No log text in exports. Local hints stay here.','导出不含日志原文。排查提示仅在本机显示。')
    : t('Excerpts may expose private data. Select only what is needed.','摘录可能包含隐私，请只勾选必要内容。')
  $('clear').textContent = privateMode ? t('Hide details','收起详情') : t('Results only','回到结果')
  rows = privateMode ? [] : prepare(data,{terms:$('terms').value.split('\n'),details:$('details').checked})
  $('demo').textContent = t('Try ','示例 · ')+(demo === 0 ? 'Claude Code' : 'Codex')
  $('source').textContent = (demo >= 0 ? t('Demo · ','示例 · ') : '')+data.formats.join(' + ')
  list()
  preview()
}
function visibleChecks() {
  return $('pending').checked ? result.items.filter(x=>x.status!=='ok') : result.items
}
function review() {
  const root = $('list')
  root.replaceChildren()
  const items = visibleChecks()
  const count = result.failed + result.unknown
  $('queue').textContent = count+t(' to review · ',' 项待复查，共 ')+result.items.length+t(' total',' 项')
  if (!items.length) root.append(el('p','row',result.items.length ? t('No outstanding checks.','没有待复查项。')
    : data.rows.length ? t('No recognized shell calls. Choose Resume & transfer for a draft.','未识别到命令。点“恢复与交接”生成交接稿。')
    : t('Open a file or try a demo.','可打开文件或加载示例。')))
  for (const x of items.slice(0,pageSize)) {
    const local = data.latest.get(x.check)
    const card = el('article','check'+(x.status==='ok'?'':' review'))
    const meta = el('div','meta')
    const label = x.retry ? t('Passed on retry','重跑通过') :
      {ok:t('Passed','通过'),failed:t('Failed','失败'),unknown:t('Verify','待确认')}[x.status]
    meta.append(el('b','',t('Check #','检查 #')+x.check),el('span','badge '+x.status,label),
      el('em','',x.attempts.length+t(x.attempts.length===1?' run · L':' runs · L',' 次执行 · L')+local.line))
    card.append(meta)
    const advice = x.status==='unknown' ? 'pending' : hint(local)
    if (advice) card.append(el('p','',t(...hints[advice])))
    else card.append(el('p','',x.retry?t('A later attempt passed.','相同命令已在之后的执行中通过。'):t('Last recorded exit succeeded.','最后一次执行成功退出。')))
    const toggle = el('button','',t('Inspect locally','仅在本机查看详情'))
    const content = el('div','body code')
    content.hidden = true
    toggle.onclick = () => {
      content.hidden = !content.hidden
      content.textContent = content.hidden ? '' : mask(local.text + (local.detail?'\n\n'+local.detail:'')).text
      toggle.textContent = content.hidden ? t('Inspect locally','仅在本机查看详情') : t('Hide details','收起详情')
    }
    card.append(toggle,content)
    root.append(card)
  }
  $('more').hidden = items.length <= pageSize
}
function list() {
  if (privateMode) return review()
  const filter = $('view').value
  const q = $('filter').value.trim().toLowerCase()
  const found = rows.filter(r => (filter==='all' || r.kind===filter || r.status===filter
    || (filter==='masks' && r.masks) || (filter==='picked' && ids.has(r.id))) && r.text.toLowerCase().includes(q))
  const root = $('list')
  root.replaceChildren()
  if (!found.length) root.append(el('p','row',rows.length ? t('No matches','无匹配项') : t('Open a file or try a demo','可打开文件或加载示例')))
  for (const r of found.slice(0,pageSize)) {
    const item = el('label','row')
    const checkbox = el('input','')
    checkbox.type = 'checkbox'
    checkbox.checked = ids.has(r.id)
    checkbox.onchange = () => {
      if (checkbox.checked) ids.add(r.id)
      else ids.delete(r.id)
      if (filter==='picked') list()
      preview()
    }
    const wrap = el('div','')
    const meta = el('div','meta')
    const name = {command:t('Shell','命令'), user:t('Request','用户'),assistant:t('Assistant','助手')}[r.kind]
    meta.append(el('b','',name),el('em','','L'+r.line+(r.end ? ' → L'+r.end : '')))
    if (r.status) meta.append(el('span','badge '+r.status,{ok:t('Passed','通过'),failed:t('Failed','失败'),unknown:t('Unknown','未知')}[r.status]))
    if (r.masks) meta.append(el('span','badge',r.masks+t(' masked',' 处脱敏')))
    wrap.append(meta,el('div',r.status?'body code':'body',r.text.slice(0,350)+(r.text.length>350?' …':'')))
    item.append(checkbox,wrap)
    root.append(item)
  }
  $('more').hidden = found.length <= pageSize
}
function preview() {
  $('ack').checked = false
  const r = privateMode ? {...result,items:visibleChecks()} :
    report(data,rows,ids,{limit:Number($('limit').value),note:$('note').value,terms:$('terms').value.split('\n')})
  const json = $('format').value==='JSON'
  const output = !r.items.length ? '' : json ? JSON.stringify(r,null,2)+'\n' : privateMode ? checklist(r,zh) : markdown(r)
  $('selected').textContent = ids.size+' / '+rows.length+t(' selected',' 已选')
  $('stats').replaceChildren(...[
    [r.failed,t('failed','项仍失败'),'failed'],[r.retries,t('passed on retry','次重跑通过'),'ok'],
    [r.unknown,t('unknown','项未知'),''],[r.masks,t('masked','处脱敏'),'']
  ].filter(([n])=>n!==undefined).map(([n,label,cls])=>el('span','badge '+(n?cls:'ok'),n+' '+label)))
  $('preview').textContent = output
  $('size').textContent = (new Blob([output]).size/1024).toFixed(1)+' KB'
  $('save').textContent = t('Download ','下载 ')+(json ? '.json' : '.md')
  $('copy').textContent = t(...labels.copy)
  $('copy').disabled = $('save').disabled = !output || !privateMode
  $('status').className = warning ? 'error' : ''
  $('status').textContent = warning || [
    data.malformed.length && t('Invalid lines ','格式错误行 ')+data.malformed.slice(0,12).join(', '),
    data.orphan && data.orphan+t(' unmatched exits',' 个未匹配结果'),
    r.clipped && r.clipped+t(' truncated items',' 条内容被截断')
  ].filter(Boolean).join(' · ')
}
function switchMode(isPrivate) {
  mode = isPrivate ? 'checks' : 'excerpt'
  $('resumeCmd').textContent = ''
  $('native').open = false
  privateMode = isPrivate
  $('pending').checked = false
  for (const key of ['filter','note','terms','file']) $(key).value = ''
  $('view').value = 'all'
  $('details').checked = false
  pageSize = 80
  ids = new Set()
  translate()
  $('list').scrollTop = $('preview').scrollTop = 0
}
function reset(source,index = -1) {
  revision++
  activeMemo=''
  currentStats=null
  $('meter').textContent=''
  clearStudio()
  demo = index
  data = parse(source)
  data.latest = new Map(data.rows.filter(x=>x.kind==='command').map(x=>[x.group+1,x]))
  result = checks(data)
  warning = source && !data.rows.length ? t('No supported messages or shell calls.','未识别到支持的消息或命令。') : ''
  switchMode(true)
}
async function load(file) {
  if (!file) return
  const resume = mode==='handoff' || mode==='library'
  reset('')
  const id = revision
  try {
    if (!file.size || file.size > MAX_BYTES) throw Error()
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    if (id !== revision) return
    if (file.name?.toLowerCase().endsWith('.json') || /^\s*\{\s*"type"\s*:\s*"turnbrief\.context\.v1"/.test(text)) {
      saved = reopen(text)
      openStudio('handoff')
    } else {
      reset(text)
      if (data.rows.length && data.formats.length) setMeter(catalog(text,{modified:file.lastModified}))
      if (resume && data.rows.length) openStudio('handoff')
    }
  } catch {
    if (id !== revision) return
    warning = t('Use a UTF-8 JSONL log or a Turnbrief JSON snapshot up to 32 MiB.','请打开不超过 32 MiB 的 UTF-8 JSONL 日志或 Turnbrief JSON 快照。')
    preview()
  }
}
$('open').onclick = () => $('file').click()
$('locate').onclick = () => {
  $('locations').hidden = !$('locations').hidden
  $('locate').setAttribute('aria-expanded',String(!$('locations').hidden))
}
$('file').onchange = () => load($('file').files[0])
$('demo').onclick = () => { const i = demo===0 ? 1 : 0; reset(samples[i],i) }
$('checksMode').onclick = $('clear').onclick = () => switchMode(true)
$('excerptMode').onclick = () => { if (privateMode) switchMode(false) }
$('pending').onchange = () => { list(); preview() }
$('ack').onchange = () => {
  $('copy').disabled = $('save').disabled = !$('preview').textContent || (!privateMode && !$('ack').checked)
}
$('wipe').onclick = () => {clearLibrary();reset('')}
document.onkeydown = e => { if (e.key === 'Escape') $('wipe').onclick() }
document.onvisibilitychange = () => { if (document.hidden && privateMode) review() }
$('lang').onclick = () => { zh = !zh; if (!dirty) packet=null; translate() }
$('filter').oninput = $('view').onchange = () => {pageSize=80; list(); $('list').scrollTop=0}
$('more').onclick = () => {pageSize+=80; list()}
$('terms').oninput = $('details').onchange = refresh
$('limit').onchange = $('note').oninput = $('format').onchange = preview
for (const key of ['all','smart','none']) $(key).onclick = () => {
  ids = key==='smart' ? defaults(rows) : new Set(key==='all' ? rows.map(r=>r.id) : [])
  list()
  preview()
}
$('copy').onclick = async () => {
  if ($('copy').disabled) return
  try {
    await navigator.clipboard.writeText($('preview').textContent)
    $('copy').textContent = t('Copied','已复制')
  } catch {
    const range = document.createRange()
    range.selectNodeContents($('preview'))
    const selection = getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    $('copy').textContent = 'Ctrl / ⌘ + C'
  }
}
$('save').onclick = () => {
  if ($('save').disabled) return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([$('preview').textContent],{type:'text/plain;charset=utf-8'}))
  a.download = $('format').value==='JSON' ? 'handoff.json' : 'handoff.md'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
document.ondragover = e => {e.preventDefault(); document.body.classList.add('drag')}
document.ondragleave = () => document.body.classList.remove('drag')
document.ondrop = e => {
  e.preventDefault()
  document.body.classList.remove('drag')
  const f = e.dataTransfer.files[0]
  if (mode==='scan') loadScratch(f)
  else if (mode==='library' || e.dataTransfer.files.length>1) importLogs([...e.dataTransfer.files])
  else load(f)
}
connectDesk()
connectStudio()
reset(samples[0],0)
