import {readFileSync, writeFileSync, copyFileSync} from 'node:fs'
const read = path => readFileSync(path,'utf8').trimEnd()
const constants = Object.entries({HTML:'call.html',JS:'client.js',SW:'push.js',BRIDGE:'bridge.js'})
  .map(([name,path])=>name+'='+JSON.stringify(read(path))).join(',')
const source = read('v4.mjs').split('\n').slice(1).join('\n')
writeFileSync('worker.js', "import SDK from './sdk.txt';\nconst "+constants+";\n"+source)
copyFileSync('node_modules/@cloudflare/realtimekit/dist/browser.js','sdk.txt')
