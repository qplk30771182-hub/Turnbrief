import {readFileSync, writeFileSync} from 'node:fs'
const read = f => readFileSync(new URL(f, import.meta.url),'utf8').replace(/\r\n/g,'\n')
const samples = ['codex','claude'].map(name => read('examples/'+name+'.jsonl'))
const script = [
  read('src/core.js').replace(/^export /gm,''),
  read('src/bridge.js').replace(/^import .*$/gm,'').replace(/^export /gm,''),
  read('src/library.js').replace(/^import .*$/gm,'').replace(/^export /gm,''),
  'const samples = '+JSON.stringify(samples),
  read('src/desk.js'),
  read('src/editor.js'),
  read('src/ui.js')
].join('\n')
if (/<\/script/i.test(script)) throw new Error('Unsafe script delimiter')
const html = read('src/template.html').replace('/* STYLE */',()=>read('src/style.css')+'\n'+read('src/desk.css'))
  .replace('/* SCRIPT */',()=>script)
writeFileSync(new URL('index.html',import.meta.url),html)
