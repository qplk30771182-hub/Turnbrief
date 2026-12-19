#!/usr/bin/env node
import {readFileSync, statSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {MAX_BYTES, parse, prepare, defaults, report, markdown, checks, checklist, mask} from './src/core.js'
import {recover, compose, reopen} from './src/bridge.js'

const usage = [
  'node cli.js FILE.jsonl [--json] [--strict] [--pending] [--excerpts [--all] [--details] [--limit 1200] [--mask-file FILE]]',
  'node cli.js LOG_OR_SNAPSHOT --handoff codex|claude|gemini|chatgpt|other [--short] [--zh] [--mask-file FILE]',
  'node cli.js LOG_OR_SNAPSHOT --snapshot [--zh] [--mask-file FILE]',
  'node cli.js TEXT_FILE --scan [--mask-file FILE]'
].join('\n')
function main() {
  const flag = {type:'boolean'}
  const {values:v, positionals} = parseArgs({allowPositionals:true, options:{
    help:flag, all:flag, json:flag, details:flag, strict:flag, excerpts:flag, pending:flag,
    limit:{type:'string'}, 'mask-file':{type:'string'},handoff:{type:'string'},snapshot:flag,scan:flag,short:flag,zh:flag
  }})
  if (v.help) { console.log(usage); return }
  const edit=v.handoff!==undefined || v.snapshot || v.scan
  if ([v.handoff!==undefined,v.scan,v.snapshot].filter(Boolean).length>1 ||
    (edit && (v.excerpts || v.pending || v.strict || v.json)) ||
    (v.short && !v.handoff) || (v.zh && !v.handoff && !v.snapshot)) throw Error()
  if (!v.excerpts && (v.all || v.details || v.limit !== undefined || (!edit && v['mask-file'] !== undefined))) throw Error()
  if (v.excerpts && v.pending) throw Error()
  const limit = Number(v.limit ?? 1200)
  if (positionals.length !== 1 || !Number.isInteger(limit) || limit < 80 || limit > 20000)
    throw Error()
  const file = positionals[0]
  if (!statSync(file).isFile() || statSync(file).size > MAX_BYTES) throw Error()
  const decoder=new TextDecoder('utf-8',{fatal:true})
  const terms = v['mask-file']!==undefined ? decoder.decode(readFileSync(v['mask-file'])).split(/\r?\n/) : []
  const source=decoder.decode(readFileSync(file))
  if (edit) {
    if (!source.trim() || source.includes('\0')) throw Error()
    if (v.scan) {
      const r=mask(source,terms)
      console.error(r.count+' mask hits. Inspect output before sharing.')
      process.stdout.write(r.text)
      return
    }
    const target = v.snapshot ? 'Codex' : new Map([
      ['codex','Codex'],['claude','Claude Code'],['gemini','Gemini CLI'],['chatgpt','ChatGPT'],['other','Other']
    ]).get(v.handoff)
    if (!target) throw Error()
    let values
    if (/\.json$/i.test(file)) values=reopen(source)
    else {
      const data=parse(source)
      if (data.sessions.length>1 || data.formats.length>1) throw Error()
      const recovered=recover(data,v.zh)
      values=recovered.values
      if (recovered.skipped) console.error(recovered.skipped+' earlier requests omitted.')
      delete values.files
    }
    if (!values.goal && !values.progress && !values.evidence && !values.tasks && !values.next) throw Error()
    const out=compose(values,{target,zh:v.zh,terms,compact:v.short,snapshot:v.snapshot})
    if (!out.text) throw Error()
    console.error('Contains selected text. Review locally before sharing.')
    process.stdout.write(out.text+'\n')
    return
  }
  const data = parse(source)
  if (!data.rows.length) throw Error()
  if (!v.excerpts) {
    const r = checks(data)
    if (!r.items.length) {
      console.error('No recognized shell calls. Only use --excerpts if you intend to export message text.')
      process.exitCode = 1
      return
    }
    if (r.invalid || r.unmatched || r.unknown) {
      console.error('Partial evidence. Review malformed lines, unmatched exits and unknown results.')
      if (v.strict) { process.exitCode = 2; return }
    }
    if (v.pending) r.items = r.items.filter(x=>x.status!=='ok')
    process.stdout.write(v.json ? JSON.stringify(r,null,2)+'\n' : checklist(r))
    return
  }
  const rows = prepare(data,{details:v.details, terms})
  const ids = v.all ? new Set(rows.map(r => r.id)) : defaults(rows)
  const r = report(data,rows,ids,{limit})
  if (r.malformed.length || r.unknown || r.clipped || r.orphan) {
    console.error('Partial evidence. Review malformed lines, unknown results, unmatched exits and truncation.')
    if (v.strict) { process.exitCode = 2; return }
  }
  process.stdout.write(v.json ? JSON.stringify(r,null,2)+'\n' : markdown(r))
}
try { main() } catch {
  console.error('Check options and input (one UTF-8 session, snapshot or text file, max 32 MiB).\n'+usage)
  process.exitCode = 1
}
