import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,daily,localDay,searchSessions,utilization,projectNotes} from '../src/library.js'
import {parse} from '../src/core.js'
import {launchSpec,discover} from '../start.js'

const lines=items=>items.map(x=>JSON.stringify(x)).join('\n')
const user={type:'event_msg',timestamp:'2026-01-02T10:00:00',payload:{type:'user_message',message:'Keep the API stable for dev@example.com'}}
const usage=(n,d)=>({type:'event_msg',timestamp:'2026-01-0'+d+'T10:10:00',payload:{type:'token_count',
  info:{total_token_usage:{total_tokens:n},last_token_usage:{total_tokens:83},model_context_window:100}}})
test('Codex cumulative tokens use differences, context uses last turn',()=>{
  const s=catalog(lines([user,usage(120,2),usage(120,2),usage(260,3)]))
  assert.equal(s.tokens,260)
  assert.equal(utilization(s),83)
  assert.equal(daily([s],'2026-01-02').tokens,120)
  assert.equal(daily([s],'2026-01-03').tokens,140)
  assert.doesNotMatch(daily([s],'2026-01-02').text,/dev@example/)
  assert.doesNotMatch(projectNotes([s]),/dev@example/)
})
test('Claude streaming usage is counted once per message including cache tokens',()=>{
  const a={type:'assistant',message:{id:'one',usage:{input_tokens:30,cache_read_input_tokens:150,output_tokens:20},content:'debug'}}
  const s=catalog(lines([a,a]))
  assert.equal(s.tokens,200)
  assert.equal(utilization(s),null)
  assert.equal(utilization(s,400),50)
})
test('search works across tools and supports projects and line references',async()=>{
  const list=(await discover(['examples'])).entries
  assert.equal(list.length,2)
  assert.equal(searchSessions(list,'WEBHOOK')[0].match.line,2)
  assert.equal(searchSessions(list,'表头','Claude Code').length,1)
  assert.equal(searchSessions(list,'','Codex','other').length,0)
  assert.equal(searchSessions(list,'qa@example.org').length,0)
  assert.equal(list[0].tokens,null)
  assert.equal(localDay('2026-09-01T12:00:00'),'2026-09-01')
})
test('native launch accepts only a valid UUID; cross launch uses fixed binaries',()=>{
  const d=parse(lines([user]))
  assert.throws(()=>launchSpec(d,'1'))
  assert.throws(()=>launchSpec(d,'echo'))
  assert.equal(launchSpec(d,'4').args[0],'-i')
  assert.equal(launchSpec(d,'3').bin,'claude')
  assert.doesNotMatch(launchSpec(d,'2').text,/dev@example/)
})
