// Minimal DOM adapter for exercising the actual bundled event handlers in Node.
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'

function start() {
  class Element {
    constructor() {
      this.children = []
      this.value = ''
      this.textContent = ''
    }
    append(...children) { this.children.push(...children) }
    replaceChildren(...children) { this.children = children }
    setAttribute(key,value) { this[key] = value }
    add(item) { this.append(item) }
  }
  const html = readFileSync('index.html','utf8')
  const elements = Object.fromEntries([...html.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],new Element()]))
  elements.limit.value = '1200'
  elements.format.value = 'Markdown'
  const document = {
    documentElement:{}, getElementById:id => elements[id], createElement:()=> new Element(),
    querySelectorAll:()=>[], body:{classList:{remove(){},add(){}}}
  }
  runInNewContext(html.match(/<script>([\s\S]*)<\/script>/)[1],{
    document,navigator:{language:'zh-CN'},Option:Element,Blob,TextDecoder
  })
  return elements
}

test('demo, language switch, selection, privacy options and reset',()=>{
  const e = start()
  assert.equal(e.list.children.length,2)
  assert.doesNotMatch(e.preview.textContent,/webhook|npm|staging|TOKEN/)
  e.excerptMode.onclick()
  assert.equal(e.list.children.length,7)
  assert.equal(e.lang.textContent,'English')
  e.lang.onclick()
  assert.equal(e.lang.textContent,'中文')
  e.none.onclick()
  assert.equal(e.save.disabled,true)
  assert.equal(e.preview.textContent,'')
  e.all.onclick()
  e.details.checked = true
  e.details.onchange()
  assert.match(e.preview.textContent,/Missing staging fixture/)
  e.terms.value = 'staging'
  e.terms.oninput()
  assert.doesNotMatch(e.preview.textContent,/staging/)
  e.demo.onclick()
  e.format.value = 'JSON'
  e.format.onchange()
  assert.equal(e.terms.value,'')
  assert.equal(e.details.checked,false)
  assert.equal(JSON.parse(e.preview.textContent).retries,1)
  e.wipe.onclick()
  assert.equal(e.preview.textContent,'')
})

test('loading a new file discards old text, failed reads clear the report',async()=>{
  const e = start()
  const load = file => { e.file.files = [file]; return e.file.onchange() }
  const file = new Blob(['{"type":"user","message":{"content":"hello"}}\n{'])
  await load(file)
  assert.equal(e.preview.textContent,'')
  e.excerptMode.onclick()
  e.all.onclick()
  assert.match(e.preview.textContent,/hello/)
  assert.match(e.status.textContent,/2/)
  assert.doesNotMatch(e.preview.textContent,/webhook/)
  await load(new Blob([new Uint8Array([255])]))
  assert.equal(e.save.disabled,true)
  assert.equal(e.preview.textContent,'')
})
test('local detail never enters results and excerpt consent resets on edit',()=>{
  const e = start()
  const before = e.preview.textContent
  const card = e.list.children[0]
  card.children[2].onclick()
  assert.match(card.children[3].textContent,/npm run/)
  assert.equal(e.preview.textContent,before)
  e.pending.checked = true
  e.pending.onchange()
  assert.equal(e.list.children.length,1)
  e.excerptMode.onclick()
  assert.equal(e.preview.textContent,'')
  e.all.onclick()
  assert.equal(e.save.disabled,true)
  e.ack.checked = true
  e.ack.onchange()
  assert.equal(e.save.disabled,false)
  e.note.value = 'sensitive'
  e.note.oninput()
  assert.equal(e.copy.disabled,true)
  e.checksMode.onclick()
  assert.equal(e.note.value,'')
  assert.equal(e.preview.textContent,before)
})
test('studio resets approval, respects request scope and wipes private input',()=>{
  const e=start()
  e.handoffMode.onclick()
  assert.match(e.draft.textContent,/webhook/)
  e.range.value='1'
  e.range.onchange()
  assert.doesNotMatch(e.draft.textContent,/webhook/)
  e.reviewed.checked=true
  e.reviewed.onchange()
  assert.equal(e.transfer.disabled,false)
  e.target.value='ChatGPT'
  e.target.onchange()
  assert.equal(e.transfer.disabled,true)
  e.scanMode.onclick()
  e.scratch.value='dev@example.org'
  e.scratch.oninput()
  assert.equal(e.draft.textContent,'[EMAIL]')
  e.wipe.onclick()
  assert.equal(e.scratch.value,'')
  assert.equal(e.draft.textContent,'')
  assert.equal(e.inputs.children.length,0)
})
test('browser reopens a saved draft without restoring raw source',async()=>{
  const e=start()
  e.handoffMode.onclick()
  e.snap.checked=true
  e.snap.onchange()
  e.file.files=[new Blob([e.draft.textContent])]
  await e.file.onchange()
  assert.match(e.draft.textContent,/webhook/)
  assert.equal(e.native.hidden,true)
  assert.equal(e.reviewed.checked,false)
  assert.doesNotMatch(e.draft.textContent,/npm run|dev@example.org/)
})
