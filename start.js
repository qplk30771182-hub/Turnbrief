#!/usr/bin/env node
import {homedir} from 'node:os'
import {join,resolve,relative} from 'node:path'
import {readdir,readFile,stat,realpath} from 'node:fs/promises'
import {createInterface} from 'node:readline/promises'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {stdin,stdout} from 'node:process'
import {parse,MAX_BYTES} from './src/core.js'
import {catalog,searchSessions,localDay,daily,utilization} from './src/library.js'
import {recover,compose,nativeResume} from './src/bridge.js'
import {startGuard,guardError,demo} from './guard.js'

const clean=s=>s.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ')
const paths=()=>[join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions'),
  join(process.env.CLAUDE_CONFIG_DIR||join(homedir(),'.claude'),'projects')]

async function collect(root,files,depth=0) {
  if (depth>12) return
  const entries=await readdir(root,{withFileTypes:true}).catch(()=>[])
  for (const e of entries) {
    if (e.isSymbolicLink() || e.name.startsWith('.')) continue
    const path=join(root,e.name)
    if (e.isDirectory() && e.name!=='node_modules') await collect(path,files,depth+1)
    else if (e.isFile() && e.name.endsWith('.jsonl')) {
      const info=await stat(path).catch(()=>null)
      if (info) files.push({path,modified:info.mtimeMs,size:info.size})
    }
  }
}
export async function discover(roots=paths()) {
  const files=[],entries=[],seen=new Set()
  for (const root of roots) await collect(root,files)
  let bytes=0
  for (const f of files.sort((a,b)=>b.modified-a.modified)) {
    if (entries.length>=600 || f.size>MAX_BYTES || bytes+f.size>192*1024*1024) continue
    try {
      const s=catalog(new TextDecoder('utf8',{fatal:true}).decode(await readFile(f.path)),f)
      if (s.id && seen.has(s.id)) continue
      if (s.id) seen.add(s.id)
      entries.push({...s,path:f.path})
      bytes+=f.size
    } catch { /* A single incomplete or unsupported file need not block other sessions. */ }
  }
  return {entries,skipped:files.length-entries.length}
}
export function launchSpec(data,choice,zh=true) {
  if (choice==='1') {
    const cmd=nativeResume(data)
    if (!cmd) throw Error('no-id')
    const [bin,...args]=cmd.split(' ')
    return {bin,args}
  }
  const target={'2':'Codex','3':'Claude Code','4':'Gemini CLI'}[choice]
  if (!target || data.sessions.length>1 || data.formats.length!==1) throw Error('invalid-choice')
  const {values}=recover(data,zh)
  delete values.files
  const {text}=compose(values,{target,zh})
  if (!text) throw Error('no-draft')
  return {bin:{'2':'codex','3':'claude','4':'gemini'}[choice],args:choice==='4'?['-i',text]:[text],text}
}
async function launch(spec) {
  const child=spawn(spec.bin,spec.args,{stdio:'inherit',shell:false})
  await new Promise((ok,fail)=>{
    child.once('error',()=>fail(Error('missing-cli')))
    child.once('exit',code=>{process.exitCode=code??1;ok()})
  })
}
async function main() {
  const args=process.argv.slice(2)
  const zh=!args.includes('--en')
  const t=(a,b)=>zh?b:a
  if (args.includes('--help')) {
    console.log('node start.js [--en] [--daily] [--dir SELECTED_FOLDER]\nReads local Codex/Claude JSONL after confirmation. --daily explicitly requests a report on stdout.')
    return
  }
  const i=args.indexOf('--dir')
  if (i>=0 && !args[i+1]) throw Error()
  const roots=i>=0?[resolve(args[i+1])]:paths()
  if (args.includes('--daily')) {
    const {entries,skipped}=await discover(roots)
    console.error('Skipped:',skipped)
    console.log(daily(entries,localDay(Date.now()),zh).text||t('No records today','今日无记录'))
    return
  }
  const io=createInterface({input:stdin,output:stdout})
  const ask=async s=>(await io.question(s+' > ')).trim()
  try {
    console.log('Turnbrief 0.4 · '+t('Working directory','当前项目'),clean(process.cwd()))
    console.log(t('1 Open recent sessions   2 New supervised task   3 Offline demo','1 最近会话与跨工具交接   2 新建监管任务   3 离线演练'))
    const action=await ask(t('Choose','请选择'))
    if (action==='3') return await demo()
    if (action==='2') {
      if (args.includes('--pick-project')) {
        const project=(await ask(t('Trusted local project folder','输入可信项目目录的完整路径'))).replace(/^"|"$/g,'')
        if (!project) return
        process.chdir(await realpath(project))
        console.log(clean(process.cwd()))
      }
      const task=await ask(t('Task for signed-in Codex (uses quota)','发给已登录 Codex 的任务（消耗额度）'))
      if (!task) return
      const permission=await ask(t('Enter read or write for trusted workspace edits, otherwise cancel','输入 read 只读，或 write 允许编辑当前可信项目，其他输入取消'))
      io.close()
      if (['read','write'].includes(permission)) await startGuard({task,write:permission==='write'})
      return
    }
    if (action!=='1') return
    console.log(roots.map(clean).join('\n'))
    if (await ask(t('Read these local session folders? y','允许本次在内存索引这些会话目录？输入 y'))!=='y') return
    const {entries,skipped}=await discover(roots)
    console.log(entries.length+t(' indexed, skipped ',' 份已索引，跳过 ')+skipped)
    if (!entries.length) return
    const q=await ask(t('Search or press Enter for recent','输入关键词，回车显示最近记录'))
    const matches=searchSessions(entries,q).slice(0,30)
    for (const [n,{s,match}] of matches.entries()) {
      const pct=utilization(s)
      console.log(n+1,localDay(s.time),s.tool,clean(s.label),clean(match?.text||s.title),pct>=80?'⚠ '+pct+'%':'')
    }
    const chosen=matches[Number(await ask(t('Session number','选择会话序号')))-1]?.s
    if (!chosen) return
    if ((await stat(chosen.path)).size>MAX_BYTES) throw Error()
    const data=parse(await readFile(chosen.path,'utf8'))
    if (chosen.id && chosen.id!==data.sessions[0]) throw Error('thread-changed')
    if (chosen.label && relative(await realpath(chosen.project),await realpath(process.cwd()))!=='') {
      if (await ask(t('Switch to this trusted local project? Type yes','确认是自己的可信项目后，输入 yes 切换到此目录')+' '+clean(chosen.project))!=='yes') return
      process.chdir(await realpath(chosen.project))
    }
    console.log(t('1 Resume original   2 Codex   3 Claude   4 Gemini   5 Watch Codex quota','1 继续原会话   2 交接 Codex   3 交接 Claude   4 交接 Gemini   5 监管 Codex 额度'))
    const choice=await ask(t('Choose','请选择'))
    if (choice==='5' && nativeResume(data).startsWith('codex ')) {
      const permission=await ask(t('One quota retry within 24 h. Enter read or write to authorize','24 小时内允许自动续跑一次，输入 read 只读或 write 允许工作区编辑'))
      io.close()
      if (['read','write'].includes(permission)) await startGuard({id:chosen.id,watch:true,write:permission==='write'})
      return
    }
    const spec=launchSpec(data,choice,zh)
    if (spec.text) {
      console.log(spec.text)
      if (await ask(t('This text will be visible in process arguments and sent to the chosen AI. Type send after review','以上文字将出现在进程参数中并发送给目标 AI。核对后输入 send，其他输入取消'))!=='send') return
    }
    io.close()
    await launch(spec)
  } finally { io.close() }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{
    if (e.message==='missing-cli') console.error('Native CLI unavailable. Use the offline HTML handoff instead. 未找到原生 CLI，请用离线页面复制交接稿。')
    else guardError(e)
  })
