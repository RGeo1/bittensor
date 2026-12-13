// Build a static prototype bundle: real React UI + demo/mock-api.js.
import { execSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const web = resolve(root, 'web')
const webDist = resolve(web, 'dist')
const dist = resolve(root, 'demo', 'dist')

console.log('[demo] building frontend...')
execSync('npm run build', { cwd: web, stdio: 'inherit' })

rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })
for (const entry of readdirSync(webDist)) {
  cpSync(resolve(webDist, entry), resolve(dist, entry), { recursive: true })
}
cpSync(resolve(root, 'demo', 'mock-api.js'), resolve(dist, 'mock-api.js'))
cpSync(resolve(root, 'demo', 'vercel.json'), resolve(dist, 'vercel.json'))

const index = resolve(dist, 'index.html')
let html = readFileSync(index, 'utf8')
if (!html.includes('/mock-api.js')) {
  html = html.replace(
    '</head>',
    '<meta name="robots" content="noindex"><script src="/mock-api.js"></script></head>',
  )
  writeFileSync(index, html)
}
console.log('[demo] ready:', dist)
