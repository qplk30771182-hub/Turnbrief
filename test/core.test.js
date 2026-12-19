import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {parse,prepare,mask,defaults,report,markdown,checks,checklist,hint} from '../src/core.js'

const sample = name => readFileSync(new URL('../examples/'+name+'.jsonl',import.meta.url),'utf8')
const codex = sample('codex')
const claude = sample('claude')
function build(src, options={}) {
  const data = parse(src)
  const rows = prepare(data,options)
  return report(data,rows,defaults(rows),options)
}
const event = (message, type='user_message')=>JSON.stringify({type:'event_msg',payload:{type,message}})
const response = payload=>JSON.stringify({type:'response_item',payload})
const call = (id,cmd='test',workdir='.') => response({type:'function_call',name:'exec_command',arguments:JSON.stringify({cmd,workdir}),call_id:id})
const exit = (id,code) => response({type:'function_call_output',call_id:id,output:'Exit code: '+code+'\nOutput:\nmore'})

test('Codex links failures and retains latest outstanding exit',()=>{
  const r = build(codex)
  assert.deepEqual([r.failed,r.unknown,r.retries,r.items.length,r.omitted],[1,0,1,6,1])
  assert.equal(r.items[2].retryOf,3)
  assert.equal(r.items[2].end,7)
  assert.doesNotMatch(JSON.stringify(r),/staging fixture|dev@example|demo_not/)
})
test('Claude multi-block events preserve source lines and unicode',()=>{
  const r = build(claude)
  assert.equal(r.retries,1)
  assert.equal(r.items[2].line,4)
  assert.match(markdown(r),/空表/)
  assert.doesNotMatch(markdown(r),/qa@example/)
})
test('tool output requires opt-in and uses the same masking rules',()=>{
  const r = build(codex,{details:true})
  assert.match(markdown(r),/staging fixture/)
  assert.doesNotMatch(markdown(r),/demo_not/)
  assert.equal(r.masks,2)
})
test('malformed trailing record and blank lines preserve physical offsets',()=>{
  const r = build('\uFEFF\n'+event('hi')+'\r\n\n{')
  assert.deepEqual(r.malformed,[4])
  assert.equal(r.items[0].line,2)
  assert.equal(r.records,2)
})
test('ignores private analysis, developer messages, tool data and sidechains',()=>{
  const r = build([response({type:'reasoning',text:'hidden'}),
    response({type:'message',role:'developer',content:'hidden'}),
    event('<environment_context>hidden'),
    JSON.stringify({type:'assistant',isSidechain:true,message:{content:'hidden'}}),
    JSON.stringify({type:'user',message:{content:[{type:'tool_result',content:'hidden'}]}})].join('\n'))
  assert.equal(r.items.length,0)
})
test('pair duplicate event views once without losing repeated prompts',()=>{
  const mirror = response({type:'message',role:'user',content:[{type:'input_text',text:'again'}]})
  const r = build([event('again'),mirror,event('again'),mirror].join('\n'))
  assert.equal(r.duplicates,2)
  assert.equal(r.items.length,2)
})
test('matching uses raw command and workdir, not masked display text',()=>{
  for (const second of [call('b','test','other'),call('b','test2')]) {
    const r = build([call('a'),exit('a',1),second,exit('b',0)].join('\n'),{terms:['2']})
    assert.equal(r.retries,0)
    assert.equal(r.failed,1)
  }
})
test('parallel commands are not labelled retries',()=>{
  assert.equal(build([call('a'),call('b'),exit('a',1),exit('b',0)].join('\n')).retries,0)
})
test('long-running shell follows empty polls but excludes interactive input',()=>{
  const start = response({type:'function_call_output',call_id:'a',output:'Process running with session ID 42\nOutput:\n'})
  const poll = chars => response({type:'function_call',name:'write_stdin',arguments:{session_id:42,chars},call_id:'b'})
  const run = chars => build([call('a'),start,poll(chars),exit('b',0)].join('\n'))
  assert.equal(run('').items[0].end,4)
  assert.equal(run('').items[0].status,'ok')
  assert.equal(run('input').items[0].status,'unknown')
})
test('new session breaks matching',()=>{
  assert.equal(build([call('a'),exit('a',1),'{"type":"session_meta"}',call('b'),exit('b',0)].join('\n')).retries,0)
})
test('no inferred success from normal text, running shell or missing results',()=>{
  assert.equal(build(call('x')).unknown,1)
  assert.equal(build([call('x'),response({type:'function_call_output',call_id:'x',output:'Process running\nOutput:\nExit code: 0'})].join('\n')).unknown,1)
  assert.equal(build(exit('x',0)).orphan,1)
  assert.equal(build(claude.replace('"is_error":false,','')).unknown,1)
})
test('selection changes counts, output and inferred retries',()=>{
  const d = parse(codex), rows = prepare(d)
  const r = report(d,rows,new Set([3]))
  assert.equal(r.failed,0)
  assert.equal(r.retries,0)
  assert.doesNotMatch(markdown(r),/blocked|L3/)
})
test('common secrets and home paths',()=>{
  for (const x of ['Authorization: Bearer PRIVATE','--password "hello PRIVATE"','GITHUB_TOKEN=PRIVATE',
    'https://person:PRIVATE@demo.test/','/home/PRIVATE/file','C:\\Users\\PRIVATE\\Desktop',
    'PRIVATE@example.com','Cookie: k=PRIVATE','sk-test_PRIVATE_123456','-----BEGIN PRIVATE KEY-----\nPRIVATE\n-----END PRIVATE KEY-----']) {
    assert.doesNotMatch(mask(x).text,/PRIVATE(?! KEY)/)
    assert.ok(mask(x).count)
  }
})
test('literal custom terms also cover notes',()=>{
  const r = build(event('hello (x)'),{terms:['(x)'],note:'ask (x)'})
  assert.equal(r.masks,2)
  assert.doesNotMatch(markdown(r),/\(x\)/)
})
test('token budget is ordinary text, token assignments are masked',()=>{
  assert.equal(mask('token budget 2048').count,0)
  assert.equal(mask('TOKEN=secret').text,'[SECRET]')
})
test('legacy shell output contains a structured exit status',()=>{
  const output = JSON.stringify({metadata:{exit_code:1},output:'detail'})
  const r = build([call('a'),response({type:'function_call_output',call_id:'a',output})].join('\n'))
  assert.equal(r.failed,1)
})
test('mask before clipping and indent untrusted Markdown',()=>{
  const r = build(event('a\n# Heading\n'+'z'.repeat(90)+' TOKEN=SHH'),{limit:80})
  assert.equal(r.clipped,1)
  assert.equal(r.masks,1)
  assert.match(markdown(r),/\n    # Heading/)
})
test('CLI roundtrip with machine output and strict rejection',()=>{
  const run = (...args)=>spawnSync(process.execPath,['cli.js',...args],{encoding:'utf8'})
  const ok = run('examples/codex.jsonl','--excerpts','--json','--strict')
  assert.equal(ok.status,0)
  assert.deepEqual(JSON.parse(ok.stdout),JSON.parse(JSON.stringify(build(codex))))
  const bad = run('examples/codex.jsonl','--excerpts','--limit','80','--strict')
  assert.equal(bad.status,2)
  assert.equal(bad.stdout,'')
  assert.equal(run('examples/codex.jsonl','--limit','-1').status,1)
})
test('status-only projection cannot copy arbitrary unrecognized secrets',()=>{
  const secret = 'PrivateProduct_Northwind_乱码'
  const src = [event(secret),call(secret,secret,secret),response({type:'function_call_output',
    call_id:secret,output:'Exit code: 1\nOutput:\n'+secret})].join('\n')
  const r = checks(parse(src))
  assert.equal(r.failed,1)
  assert.deepEqual(Object.keys(r.items[0]).sort(),['attempts','check','retry','status'])
  for (const s of [JSON.stringify(r),checklist(r),checklist(r,true)]) assert.ok(!s.includes(secret))
})
test('pending failures sort first and hints are local only',()=>{
  const data = parse(codex)
  const r = checks(data)
  assert.deepEqual(r.items.map(x=>x.check),[2,1])
  assert.equal(r.retries,1)
  assert.equal(hint(data.rows[5]),'fixture')
  assert.doesNotMatch(JSON.stringify(r),/fixture|demo|staging|Codex|npm/)
  assert.equal(hint({status:'failed',detail:'ModuleNotFoundError'}),'module')
})
test('missing or concurrent earlier result prevents confident success',()=>{
  for (const lines of [[call('a'),call('b'),exit('b',0)],[call('a'),call('b'),exit('a',1),exit('b',0)]]) {
    const r = checks(parse(lines.join('\n')))
    assert.equal(r.unknown,1)
    assert.equal(r.retries,0)
  }
})
test('CLI never opts into text implicitly',()=>{
  const run = (...args)=>spawnSync(process.execPath,['cli.js','examples/codex.jsonl',...args],{encoding:'utf8'})
  assert.doesNotMatch(run().stdout,/npm|staging|webhook/)
  assert.equal(JSON.parse(run('--json','--pending').stdout).items.length,1)
  for (const opt of ['--all','--details']) {
    assert.equal(run(opt).status,1)
    assert.equal(run(opt).stdout,'')
  }
})
test('offline bundle has no external dependencies and compiles',()=>{
  const html = readFileSync('index.html','utf8')
  assert.match(html,/connect-src 'none'/)
  assert.doesNotMatch(html,/<script src|<link |innerHTML|localStorage|indexedDB|fetch\(/)
  new Function(html.match(/<script>([\s\S]*)<\/script>/)[1])
})
