import {parse,mask,checks} from './core.js'

export function localDay(input) {
  const date=new Date(input)
  if (Number.isNaN(+date)) return ''
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}
const amount=x=>Number.isSafeInteger(x)&&x>=0?x:0
const total=u=>amount(u?.total_tokens)||amount(u?.input_tokens)+amount(u?.output_tokens)+
  amount(u?.cache_creation_input_tokens)+amount(u?.cache_read_input_tokens)

export function catalog(source,{modified=0,fallback='',windowSize=0}={}) {
  const data=parse(source)
  if (!data.formats.length || !data.rows.length) throw Error('unsupported')
  const days=new Map(),dates=[],seen=new Map()
  const baseline=modified?localDay(modified):''
  let cwd='',cumulative=0,context=null,limit=0,tokens=0,known=false,latest=0,compactions=0
  const day=d=>{
    if (!days.has(d)) days.set(d,{tokens:0,known:false,requests:0,runs:0,failed:0})
    return days.get(d)
  }
  function add(date,n) {
    day(date).tokens+=n
    day(date).known=known=true
    tokens+=n
  }
  const lines=source.replace(/^\uFEFF/,'').split(/\r?\n/)
  for (const [i,line] of lines.entries()) {
    let x
    try { x=JSON.parse(line) } catch {continue}
    if (!x || typeof x!=='object') continue
    const p=x.payload
    const stamp=typeof x.timestamp==='string'?Date.parse(x.timestamp):NaN
    if (Number.isFinite(stamp)) latest=Math.max(latest,stamp)
    const date=dates[i+1]=Number.isFinite(stamp)?localDay(stamp):baseline
    if (!cwd) {
      const candidate=x.type==='session_meta'?p?.cwd:x.cwd
      if (typeof candidate==='string') cwd=candidate
    }
    if (x.type==='compacted' || x.subtype==='compact_boundary' || p?.type==='context_compacted') {
      compactions++
      context=null
    }
    if (x.type==='event_msg' && p?.type==='token_count' && p.info) {
      const info=p.info
      const current=total(info.total_token_usage)
      if (current) {
        add(date,Math.max(0,current-cumulative))
        cumulative=Math.max(cumulative,current)
      }
      const last=total(info.last_token_usage)
      if (last) context=last
      if (amount(info.model_context_window)) limit=info.model_context_window
    }
    if (x.type==='turn.completed' && x.usage) {
      add(date,total(x.usage))
      context=total(x.usage)
    }
    if (x.type==='assistant' && !x.isSidechain && !x.isMeta && x.message?.usage) {
      // Claude streams may repeat one message ID with updated token totals.
      const id=x.message.id || Symbol()
      const n=total(x.message.usage)
      const old=seen.get(id)??0
      if (n>=old) {
        add(date,n-old)
        seen.set(id,n)
        context=n
      }
    }
  }
  const rows=[]
  for (const row of data.rows) {
    const at=dates[row.line]||baseline
    const summary=day(at)
    const text=mask(row.text).text
    rows.push({line:row.line,kind:row.kind,text,day:at})
    if (row.kind==='user') {
      summary.requests++
      if (!summary.first) summary.first=text.slice(0,180)
    }
    if (row.kind==='assistant') summary.last=text.slice(0,240)
    if (row.kind==='command') {
      summary.runs++
      if (row.status==='failed') summary.failed++
    }
  }
  const result=checks(data)
  const project=cwd.replace(/[\\/]+$/,'').replace(/\\/g,'/')
  const label=mask(project.split('/').at(-1)||'').text.slice(0,70)
  const title=(rows.find(x=>x.kind==='user')?.text||rows.at(-1).text).replace(/\s+/g,' ').slice(0,110)
  return {id:data.sessions.length===1?data.sessions[0]:null,tool:data.formats.join(' + '),
    title,rows,project:project||fallback,label,days,tokens:known?tokens:null,context,
    limit:limit||amount(windowSize),compactions,time:latest||modified,invalid:data.malformed.length,
    pending:result.failed+result.unknown,failed:result.failed}
}

export function utilization(s,custom=0) {
  const limit=s.limit || amount(custom)
  return limit && s.context!=null?Math.round(s.context*100/limit):null
}
export function searchSessions(list,query='',tool='',project='') {
  const q=query.toLowerCase().trim()
  const out=[]
  for (const s of list) {
    if ((tool && s.tool!==tool) || (project && s.project!==project)) continue
    let match
    if (q) {
      for (const row of s.rows) {
        const index=row.text.toLowerCase().indexOf(q)
        if (index<0) continue
        match={line:row.line,text:row.text.slice(Math.max(0,index-40),index+100)}
        break
      }
      if (!match && !s.label.toLowerCase().includes(q)) continue
    }
    out.push({s,match})
  }
  return out.sort((a,b)=>b.s.time-a.s.time)
}
export function daily(list,date,zh=false) {
  const t=(a,b)=>zh?b:a
  let requests=0,runs=0,failed=0,tokens=0,known=0
  const parts=[]
  for (const s of list) {
    const d=s.days.get(date)
    if (!d) continue
    requests+=d.requests
    runs+=d.runs
    failed+=d.failed
    tokens+=d.tokens
    if (d.known) known++
    const quote=v=>v?.replace(/\s+/g,' ').trim()
    parts.push(['## '+s.tool+' · '+t('Session ','会话 ')+(parts.length+1),
      d.first&&t('Request excerpt','需求摘录')+'\n> '+quote(d.first),
      d.last&&t('Last update · unverified','最后进度 · 待核实')+'\n> '+quote(d.last),
      t('Runs ','命令 ')+d.runs+t(' · failed attempts ',' · 失败次数 ')+d.failed+
        ' · Tokens '+(d.known?d.tokens:'—')].filter(Boolean).join('\n\n'))
  }
  const text=parts.length?['# Turnbrief · '+(date||t('Undated','无日期')),
    parts.length+t(' sessions · ',' 个会话 · ')+requests+t(' requests · ',' 次请求 · ')+runs+
      t(' commands · ',' 条命令 · ')+failed+t(' failed attempts',' 次执行失败'),
    'Tokens '+(known?tokens:'—')+' · '+t('metered ','有用量记录 ')+known+'/'+parts.length,
    ...parts].join('\n\n'):''
  return {requests,runs,failed,tokens,known,count:parts.length,text}
}
export function projectNotes(list,zh=false) {
  const t=(a,b)=>zh?b:a
  const keep=/(?:必须|不要|禁止|保留|约定|决策|采用|不能|只允许|\b(?:must|avoid|never|always|keep|use only|do not|decided)\b)/i
  const lines=new Set()
  for (const s of list) for (const r of s.rows.slice().reverse()) {
    if (r.kind==='user' && keep.test(r.text)) lines.add(r.text.replace(/\s+/g,' ').slice(0,280))
    if (lines.size>=12) break
  }
  return [t('Project rules to verify','待核对的项目约定'),...[...lines].slice(0,12).map(x=>'- '+x),
    '',t('Decisions and next steps','决策与后续任务')].join('\n')
}
