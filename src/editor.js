let mode='checks', saved, packet, controls={}, scratchRev=0
let dirty=false, activeRange=0
const editorLabels={
  range:['Recover from','恢复范围'],full:['Full session','整段会话'],three:['Last 3 requests','最近 3 次请求'],last:['Last request only','最后一次请求'],
  handoffMode:['Resume & transfer','恢复与交接'],scanMode:['Privacy scan','隐私检查'],
  restore:['Reset draft','重置草稿'],native:['Resume in the original CLI','在原工具里恢复会话'],
  nativeTip:['Use this command in your original project only if the session still exists. The ID stays out of the draft.','原会话仍保存在本机时，在原项目终端运行下方命令。编号不会写入交接稿。'],
  scratch:['Paste text, code or a log here','粘贴文字、代码或日志'],
  pickText:['Open text file','打开文本文件'],erase:['Clear text','清空文本'],
  custom:['Also hide exact phrases · one per line','额外隐藏的词句 · 每行一个'],
  short:['Short','精简'],snap:['Save for later','可恢复快照'],
  reviewed:['I reviewed the preview for sensitive text.','我已检查预览中的敏感内容。']
}

function clearStudio() {
  dirty=false
  activeRange=0
  $('range').value='0'
  scratchRev++
  saved=packet=null
  controls={}
  for (const id of ['scratch','custom','textFile']) $(id).value=''
  for (const id of ['short','snap','reviewed']) $(id).checked=false
  for (const id of ['draft','fileInfo','resumeCmd','safety','origin','how']) $(id).textContent=''
  $('inputs').replaceChildren()
  $('findings').replaceChildren()
  $('native').open=false
  $('transfer').disabled=$('download').disabled=true
}

function openStudio(which) {
  if (mode==='excerpt') switchMode(true)
  mode=which
  $('native').open=false
  $('resumeCmd').textContent=''
  $('list').replaceChildren()
  $('status').textContent=''
  showMode()
}

function initFields() {
  const scope=recent(data,activeRange)
  packet = saved ? {values:saved,masked:0,skipped:0} : recover(scope,zh)
  if (!saved) packet.values.memory=activeMemo
  dirty=false
  $('inputs').replaceChildren()
  controls={}
  for (const key of Object.keys(fields)) {
    const label=el('label','')
    const check=el('input','')
    check.type='checkbox'
    check.checked=key!=='files' || Boolean(saved)
    const title=el('span','')
    label.append(check,title)
    const input=el('textarea','')
    input.value=packet.values[key]
    input.disabled=!check.checked
    input.rows=input.value.length>190 ? 4 : 2
    input.maxLength=12000
    input.spellcheck=false
    input.autocomplete='off'
    input.oninput=()=>{dirty=true;renderDraft()}
    check.onchange=()=>{dirty=true;input.disabled=!check.checked;renderDraft()}
    controls[key]={title,input,check}
    const fold = !input.value && !['goal','next'].includes(key)
    if (fold) {
      const details=el('details','')
      const summary=el('summary','')
      controls[key].summary=summary
      details.append(summary,label,input)
      $('inputs').append(details)
    } else $('inputs').append(label,input)
  }
}

function showMode() {
  const lib=mode==='library'
  $('library').hidden=!lib
  $('libraryMode').setAttribute('aria-pressed',String(lib))
  $('meter').hidden=lib || mode==='scan' || !currentStats
  const scan=mode==='scan', handoff=mode==='handoff'
  const studio=scan||handoff
  $('results').hidden=studio||lib
  $('studio').hidden=!studio
  for (const key of ['checks','excerpt','scan','handoff']) $(key+'Mode').setAttribute('aria-pressed',String(mode===key))
  if (lib) return drawLibrary()
  if (!studio) return
  $('status').textContent=''
  $('explain').textContent=scan?t('Paste or drop text. No uploads.','粘贴或拖入文本，内容不上传。'):
    t('Edit locally. Nothing is sent automatically.','在本机编辑，不会自动发送。')
  $('editorTitle').textContent=scan?t('Original · local','原文 · 仅本机'):t('Recovered context','恢复的上下文')
  $('origin').textContent=scan?'':saved?t('Snapshot','快照'):$('source').textContent
  $('scanner').hidden=!scan
  $('rangeRow').hidden=scan || Boolean(saved) || data.rows.filter(x=>x.kind==='user').length<2
  for (const id of ['inputs','target','shortLabel','snapLabel','restore']) $(id).hidden=scan
  $('native').hidden=scan||!nativeResume(data)
  $('resumeCmd').textContent=$('native').open && handoff ? nativeResume(data) : ''
  $('fileInfo').textContent=''
  if (handoff) {
    if (!packet) initFields()
    for (const [k,c] of Object.entries(controls)) {
      c.title.textContent=t(...fields[k])
      c.input.setAttribute('aria-label',c.title.textContent)
      if (c.summary) c.summary.textContent='+ '+c.title.textContent
    }
    $('fileInfo').textContent=[
      data.malformed.length && t('Invalid lines ','异常行 ')+data.malformed.length,
      packet.skipped && t('Earlier requests omitted ','省略较早请求 ')+packet.skipped,
      (data.sessions.length>1||data.formats.length>1) && t('Mixed sources. Check scope.','存在多个会话，请核对范围。'),
      !packet.values.goal && t('Fill in the goal before sharing.','请补充原始目标。')
    ].filter(Boolean).join(' · ')
  }
  renderDraft()
}

function renderDraft() {
  $('transfer').disabled=$('download').disabled=true
  $('draft').textContent=''
  $('reviewed').checked=false
  const scan=mode==='scan'
  const terms=$('custom').value.split(/\r?\n/)
  const snapshot=!scan && $('snap').checked
  $('target').disabled=snapshot
  $('short').disabled=snapshot
  const target=$('target').value || 'Codex'
  let out
  if (scan) {
    if ($('scratch').value.length>524288) {
      $('fileInfo').textContent=t('Text too long. Split into smaller parts.','文字超过 524288 字符，请分段检查。')
      $('findings').replaceChildren()
      $('length').textContent=$('safety').textContent=''
      $('reviewed').disabled=true
      return
    }
    out=mask($('scratch').value,terms)
    const counts=new Map()
    for (const f of out.findings) counts.set(f.tag,(counts.get(f.tag)||0)+f.count)
    $('findings').replaceChildren(...[...counts].map(([key,n])=>el('span','badge',key+' × '+n)))
  } else {
    const values={}
    for (const [k,c] of Object.entries(controls)) if (c.check.checked) values[k]=c.input.value
    out=compose(values,{zh,target,terms,snapshot,compact:!snapshot && $('short').checked})
  }
  $('outTitle').textContent=scan?t('Masked preview','脱敏预览'):snapshot?t('Snapshot','快照预览'):t('Ready to paste','交接预览')
  $('draft').textContent=out.text
  $('length').textContent=out.text.length+t(' chars',' 字符')
  const n=out.count+(!scan ? packet.masked:0)
  $('safety').textContent=(n ? n+t(' mask hits',' 处遮盖') : t('Review needed','请人工核对'))+
    (out.cuts?' · '+out.cuts+t(' clipped',' 项截断'):'')
  $('how').textContent=scan?t('Only the preview is exported. Rules can miss secrets.','仅导出预览。规则可能漏掉敏感信息。'):
    snapshot?t('Save the JSON privately. Reopen it here to edit and switch tools.','快照为明文 JSON，请妥善保管。下次拖回此处可继续编辑或切换工具。'):
    t('Paste in a new '+target+' chat. Only send after reviewing.','复制后粘贴到 '+target+' 新会话。发送前请再次核对。')
  $('transfer').textContent=scan?t('Copy masked text','复制脱敏文本'):snapshot?t('Save snapshot','保存快照'):t('Copy handoff','复制交接稿')
  $('download').textContent=snapshot?t('Copy JSON','复制 JSON'):scan?t('Save .txt','下载 .txt'):t('Save .md','下载 .md')
  $('reviewed').disabled=!out.text.trim()
}

function deliver(copy) {
  if (!$('reviewed').checked || !$('draft').textContent.trim() || !['scan','handoff'].includes(mode)) return
  const snapshot=mode==='handoff' && $('snap').checked
  const value=$('draft').textContent
  if (snapshot!==copy) {
    const button=copy ? $('transfer') : $('download')
    return copyPreview($('draft'),button)
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}))
  a.download=snapshot?'turnbrief.context.json':mode==='scan'?'masked.txt':'turnbrief.md'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function copyPreview(element,button) {
  try {
    await navigator.clipboard.writeText(element.textContent)
    button.textContent=t('Copied','已复制')
  } catch {
    const range=document.createRange()
    range.selectNodeContents(element)
    const selection=getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    button.textContent='Ctrl / ⌘ + C'
  }
}
async function loadScratch(file) {
  if (!file) return
  const id=++scratchRev
  $('scratch').value=$('textFile').value=''
  renderDraft()
  try {
    if (!file.size||file.size>524288) throw Error()
    const value=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    if (id!==scratchRev || mode!=='scan') return
    if (value.includes('\0')) throw Error()
    $('scratch').value=value
    $('fileInfo').textContent=''
    renderDraft()
  } catch {
    if (id===scratchRev) $('fileInfo').textContent=t('Use UTF-8 text up to 512 KiB.','请使用最大 512 KiB 的 UTF-8 文本。')
  }
}
function connectStudio() {
  $('handoffMode').onclick=()=>openStudio('handoff')
  $('scanMode').onclick=()=>openStudio('scan')
  $('native').ontoggle=()=>{$('resumeCmd').textContent=$('native').open && mode==='handoff'?nativeResume(data):''}
  const canReset=()=>!dirty || confirm(t('Replace your edits with the extracted context?','重新提取会覆盖当前编辑，继续吗？'))
  $('restore').onclick=()=>{if (canReset()) {packet=null;showMode()}}
  $('range').onchange=()=>{
    if (!canReset()) { $('range').value=String(activeRange);return }
    activeRange=Number($('range').value)
    packet=null
    showMode()
  }
  $('target').onchange=$('short').onchange=$('snap').onchange=$('custom').oninput=renderDraft
  $('scratch').oninput=()=>{scratchRev++;$('fileInfo').textContent='';renderDraft()}
  $('erase').onclick=()=>{$('scratch').value='';$('scratch').oninput()}
  $('pickText').onclick=()=>$('textFile').click()
  $('textFile').onchange=()=>loadScratch($('textFile').files[0])
  $('reviewed').onchange=()=>{ $('transfer').disabled=$('download').disabled=!$('reviewed').checked || !$('draft').textContent.trim() }
  $('transfer').onclick=()=>deliver(true)
  $('download').onclick=()=>deliver(false)
}
